// Voice filter that runs on the audio thread. It gets the wasm and the weights
// already downloaded and never touches the network.
// in:  {type:'config', ...PARAMS}  {type:'reset'}  {type:'dispose'}
// out: {type:'ready', latencyMs, canIsolate}  {type:'meters', ...}
//      {type:'overload', action:'isolation-off'|'bypassed', load}  {type:'error', message}
const PARAMS = {
  enabled: 0,
  strength: 1,
  reach: 2,
  leveling: 3,
  targetDb: 4,
  isolation: 5,
  keepLaughter: 6
};
const LOAD_WINDOW_SECONDS = 2;
const MAX_QUANTUM = 480;

class VozLimpaProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();

    const { wasm, voiceWeights, isolationWeights, config, maxLoad, metersMs } =
      options.processorOptions;

    this.alive = true;
    this.bypassed = false;
    this.config = {};
    this.maxLoad = maxLoad ?? 0.6;
    this.metersEvery = metersMs ? Math.max(1, (metersMs / 1000) * sampleRate) : 0;
    this.metersCount = 0;
    this.busyMs = 0;
    this.busySamples = 0;
    this.overloads = 0;

    this.port.onmessage = ({ data }) => {
      if (data?.type === 'config') this.configure(data);
      else if (data?.type === 'reset') this.wasm?.reset();
      else if (data?.type === 'dispose') this.alive = false;
    };

    try {
      if (sampleRate !== 48000) {
        throw new Error(`needs a 48000 Hz AudioContext (got ${sampleRate})`);
      }

      this.wasm = new WebAssembly.Instance(new WebAssembly.Module(wasm)).exports;
      this.wasm._initialize();

      if (this.load(voiceWeights, this.wasm.init) !== 0) {
        throw new Error('voice weights are missing or corrupted');
      }

      const canIsolate =
        !!isolationWeights && this.load(isolationWeights, this.wasm.isolar) === 0;

      this.mapMemory();
      this.configure(config ?? {});
      this.port.postMessage({
        type: 'ready',
        latencyMs: (this.wasm.latency() / sampleRate) * 1000,
        canIsolate
      });
    } catch (error) {
      this.fail(error);
    }
  }

  load(buffer, fn) {
    if (!buffer) return -1;
    const pointer = this.wasm.alloc(buffer.byteLength);
    if (!pointer) return -1;
    new Uint8Array(this.wasm.memory.buffer).set(new Uint8Array(buffer), pointer);
    const result = fn(pointer, buffer.byteLength);
    this.wasm.release(pointer);
    return result;
  }

  mapMemory() {
    this.memory = this.wasm.memory.buffer;
    this.input = new Float32Array(this.memory, this.wasm.inp(), MAX_QUANTUM);
    this.output = new Float32Array(this.memory, this.wasm.outp(), MAX_QUANTUM);
  }

  configure(next) {
    for (const [name, id] of Object.entries(PARAMS)) {
      if (next[name] === undefined || next[name] === null) continue;
      const value = Number(next[name]);
      if (!Number.isFinite(value)) continue;
      this.config[name] = value;
      this.wasm?.set(id, value);
    }
  }

  // unprocessed audio is always better than no audio
  fail(error) {
    this.bypassed = true;
    this.port.postMessage({
      type: 'error',
      message: String(error?.message ?? error)
    });
  }

  // Date.now() is the only clock here (1 ms), but summed over hundreds of blocks
  // it converges to the real average
  trackLoad(startedAt, frames) {
    this.busyMs += Date.now() - startedAt;
    this.busySamples += frames;
    if (this.busySamples < LOAD_WINDOW_SECONDS * sampleRate) return;

    const load = this.busyMs / ((this.busySamples / sampleRate) * 1000);
    this.loadNow = load;
    this.busyMs = 0;
    this.busySamples = 0;
    this.overloads = this.maxLoad > 0 && load > this.maxLoad ? this.overloads + 1 : 0;
    if (this.overloads < 2) return;

    this.overloads = 0;
    if (this.config.isolation) {
      this.configure({ isolation: 0 });
      this.port.postMessage({ type: 'overload', action: 'isolation-off', load });
    } else {
      this.bypassed = true;
      this.port.postMessage({ type: 'overload', action: 'bypassed', load });
    }
  }

  process(inputs, outputs) {
    if (!this.alive) return false;

    const output = outputs[0];
    const frames = output?.[0]?.length ?? 0;
    if (!frames) return true;

    const channels = inputs[0];

    if (this.bypassed || frames > MAX_QUANTUM) {
      for (let c = 0; c < output.length; c++) {
        const source = channels?.[Math.min(c, channels.length - 1)];
        if (source) output[c].set(source);
        else output[c].fill(0);
      }
      return true;
    }

    const startedAt = Date.now();

    try {
      if (this.memory !== this.wasm.memory.buffer) this.mapMemory();

      if (!channels?.length) this.input.fill(0, 0, frames);
      else if (channels.length === 1) this.input.set(channels[0]);
      else {
        const [left, right] = channels;
        for (let i = 0; i < frames; i++) {
          this.input[i] = (left[i] + right[i]) * 0.5;
        }
      }

      this.wasm.run(frames);

      const clean = this.output.subarray(0, frames);
      for (let c = 0; c < output.length; c++) output[c].set(clean);
    } catch (error) {
      this.fail(error);
      return true;
    }

    this.trackLoad(startedAt, frames);

    if (this.metersEvery && (this.metersCount += frames) >= this.metersEvery) {
      this.metersCount = 0;
      const [inputDb, outputDb, gainDb, reductionDb, speech] = new Float32Array(
        this.memory,
        this.wasm.meters(),
        5
      );
      this.port.postMessage({
        type: 'meters',
        inputDb,
        outputDb,
        gainDb,
        reductionDb,
        speech,
        load: this.loadNow ?? 0
      });
    }

    return true;
  }
}

registerProcessor('vozlimpa', VozLimpaProcessor);

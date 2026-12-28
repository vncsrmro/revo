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
// two-channel microphones: how much louder the other side must be to take over, and
// how long the crossfade lasts
const SIDE_SWITCH_RATIO = 4;
const SIDE_FADE_SECONDS = 0.05;

class VozLimpaProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();

    const { wasm, voiceWeights, isolationWeights, config, maxLoad, metersMs } =
      options.processorOptions;

    this.alive = true;
    this.bypassed = false;
    this.config = {};
    this.maxLoad = maxLoad ?? 0.6;
    this.metersEvery = metersMs
      ? Math.max(1, (metersMs / 1000) * sampleRate)
      : 0;
    this.metersCount = 0;
    this.busyMs = 0;
    this.busySamples = 0;
    this.overloads = 0;
    this.sideEnergy = [0, 0];
    this.side = 0;
    this.sideMix = 0;

    this.port.onmessage = ({ data }) => {
      if (data?.type === 'config') this.configure(data);
      else if (data?.type === 'reset') this.wasm?.reset();
      else if (data?.type === 'dispose') this.alive = false;
    };

    try {
      if (sampleRate !== 48000) {
        throw new Error(`needs a 48000 Hz AudioContext (got ${sampleRate})`);
      }

      this.wasm = new WebAssembly.Instance(
        new WebAssembly.Module(wasm)
      ).exports;
      this.wasm._initialize();

      if (this.load(voiceWeights, this.wasm.init) !== 0) {
        throw new Error('voice weights are missing or corrupted');
      }

      const canIsolate =
        !!isolationWeights &&
        this.load(isolationWeights, this.wasm.isolar) === 0;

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
    new Uint8Array(this.wasm.memory.buffer).set(
      new Uint8Array(buffer),
      pointer
    );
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
    this.overloads =
      this.maxLoad > 0 && load > this.maxLoad ? this.overloads + 1 : 0;
    if (this.overloads < 2) return;

    this.overloads = 0;
    if (this.config.isolation) {
      this.configure({ isolation: 0 });
      this.port.postMessage({
        type: 'overload',
        action: 'isolation-off',
        load
      });
    } else {
      this.bypassed = true;
      this.port.postMessage({ type: 'overload', action: 'bypassed', load });
    }
  }

  // averaging two capsules cancels part of the treble, and halves the voice when only
  // one side has a microphone. so only the louder side is used
  readLoudestSide(left, right, frames) {
    let leftSum = 0;
    let rightSum = 0;
    for (let i = 0; i < frames; i++) {
      leftSum += left[i] * left[i];
      rightSum += right[i] * right[i];
    }

    const energy = this.sideEnergy;
    const first = energy[0] + energy[1] === 0;
    const keep = Math.exp(-frames / sampleRate);
    energy[0] = energy[0] * keep + leftSum;
    energy[1] = energy[1] * keep + rightSum;

    const other = 1 - this.side;
    if (energy[other] > energy[this.side] * SIDE_SWITCH_RATIO)
      this.side = other;
    if (first) this.sideMix = this.side;

    const step = 1 / (SIDE_FADE_SECONDS * sampleRate);
    for (let i = 0; i < frames; i++) {
      if (this.sideMix < this.side) {
        this.sideMix = Math.min(this.side, this.sideMix + step);
      } else if (this.sideMix > this.side) {
        this.sideMix = Math.max(this.side, this.sideMix - step);
      }
      this.input[i] = left[i] * (1 - this.sideMix) + right[i] * this.sideMix;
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
      else this.readLoudestSide(channels[0], channels[1], frames);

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

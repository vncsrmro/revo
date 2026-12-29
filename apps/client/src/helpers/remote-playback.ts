export type TPlayback = {
  volume: number;
  master: number;
  muted: boolean;
  presence: number;
  limit: boolean;
  playbackId?: string;
};

export const playbackGain = (volume: number, master: number) => {
  const individual = Number.isFinite(volume)
    ? Math.max(0, Math.min(200, volume))
    : 100;
  const group = Number.isFinite(master)
    ? Math.max(0, Math.min(100, master))
    : 100;
  return (individual * group) / 10000;
};

// keep quiet samples linear and soften peaks above -3 dBFS.
export const limitPeak = (sample: number) => {
  const magnitude = Math.abs(sample);
  if (magnitude <= 0.7) return sample;
  return Math.sign(sample) * (0.7 + 0.29 * Math.tanh((magnitude - 0.7) / 0.29));
};

// Chromium can stop pulling all inbound WebRTC audio when the last native
// stream is replaced by a Web Audio destination. Keep the original attached.
export const keepRemoteAudioActive = (
  stream: MediaStream,
  element = document.createElement('audio')
) => {
  element.muted = true;
  element.srcObject = stream;
  const release = () => {
    element.pause();
    element.srcObject = null;
  };
  try {
    return { started: element.play(), release };
  } catch (error) {
    release();
    throw error;
  }
};

export const createPlayback = (
  element: HTMLAudioElement,
  stream: MediaStream,
  failed: () => void
) => {
  let context: AudioContext | undefined;
  let keepAlive: ReturnType<typeof keepRemoteAudioActive> | undefined;
  let gain: GainNode | undefined;
  let eq: BiquadFilterNode | undefined;
  let output: MediaStreamAudioDestinationNode | undefined;
  let generation = 0;
  let currentGain = 1;
  let limited = false;
  let disposed = false;
  let resumeTimer: number | undefined;

  const release = () => {
    generation++;
    if (resumeTimer !== undefined) window.clearTimeout(resumeTimer);
    if (keepAlive) {
      keepAlive.release();
      keepAlive = undefined;
    }
    if (context) {
      const closing = context.close();
      closing.catch(() => {});
      context = undefined;
    }
    gain = undefined;
    eq = undefined;
    output = undefined;
  };

  const play = (source: MediaStream, volume: number, onFailure = failed) => {
    element.volume = volume;
    if (element.srcObject === source && !element.paused) return;
    element.srcObject = source;
    const token = generation;
    const playing = element.play();
    playing.catch(() => {
      if (token === generation && !disposed && element.srcObject === source)
        onFailure();
    });
  };

  const update = (options: TPlayback) => {
    if (disposed) return;
    element.muted = options.muted;
    currentGain = playbackGain(options.volume, options.master);
    if (currentGain <= 1 && !options.presence && !options.limit) {
      if (context) release();
      play(stream, currentGain);
      return;
    }
    if (context && limited !== options.limit) release();
    const token = generation;
    const fallback = () => {
      if (token !== generation || disposed) return;
      release();
      play(stream, Math.min(1, currentGain));
      failed();
    };
    try {
      if (!context) {
        context = new AudioContext();
        keepAlive = keepRemoteAudioActive(stream);
        keepAlive.started.catch(fallback);
        const source = context.createMediaStreamSource(stream);
        eq = context.createBiquadFilter();
        eq.type = 'peaking';
        eq.frequency.value = 3000;
        eq.Q.value = 1;
        gain = context.createGain();
        output = context.createMediaStreamDestination();
        source.connect(eq);
        eq.connect(gain);
        limited = options.limit;
        if (limited) {
          const limiter = context.createWaveShaper();
          // scale into the shaper's input range before applying the soft knee.
          const scale = context.createGain();
          scale.gain.value = 0.25;
          limiter.curve = Float32Array.from({ length: 4097 }, (_, i) =>
            limitPeak((i - 2048) / 512)
          );
          gain.connect(scale);
          scale.connect(limiter);
          limiter.connect(output);
        } else gain.connect(output);
        if (context.state === 'suspended') {
          // autoplay restrictions can leave resume pending indefinitely.
          resumeTimer = window.setTimeout(() => {
            if (context?.state === 'suspended') fallback();
          }, 3000);
          const resumed = context.resume();
          resumed.catch(fallback);
        }
      }
      if (!gain || !eq || !output) throw new Error('Playback unavailable');
      eq.gain.value = Math.max(-6, Math.min(6, options.presence));
      gain.gain.value = currentGain;
      play(output.stream, 1, fallback);
    } catch {
      fallback();
    }
  };

  const dispose = () => {
    disposed = true;
    release();
    element.pause();
    element.srcObject = null;
  };
  return { update, dispose };
};

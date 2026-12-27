import isolationWeightsUrl from '@/assets/vozlimpa/isolar.vlw?url';
import voiceWeightsUrl from '@/assets/vozlimpa/voz.vlw?url';
import wasmUrl from '@/assets/vozlimpa/vozlimpa.wasm?url';
import vozLimpaProcessorUrl from '@/audio-worklets/vozlimpa-processor.js?url';
import { voiceLogger } from '@/helpers/browser-logger';
import { i18n } from '@/i18n';
import type { TVoiceFilterConfig } from '@/types';
import { toast } from 'sonner';
import { createWorkletLoader } from './create-worklet-loader';

const VOZLIMPA_WORKLET_NAME = 'vozlimpa';
const VOZLIMPA_SAMPLE_RATE = 48000;
const VOZLIMPA_READY_TIMEOUT_MS = 30000;
// share of real time the filter may use before it gives up its heavier parts
const VOZLIMPA_MAX_LOAD = 0.6;

const { ensureLoaded: ensureVozLimpaWorkletLoaded } = createWorkletLoader({
  url: vozLimpaProcessorUrl,
  errorLabel: 'voz limpa'
});

const fetchAsset = async (url: string) => {
  const response = await fetch(url);

  if (!response.ok) throw new Error(`failed to load ${url}`);

  return response.arrayBuffer();
};

const postVozLimpaConfig = (
  node: AudioWorkletNode,
  config: TVoiceFilterConfig
) => {
  node.port.postMessage({ type: 'config', ...config });
};

const createVozLimpaChain = async (
  inputStream: MediaStream,
  config: TVoiceFilterConfig
) => {
  const ctx = new AudioContext({
    sampleRate: VOZLIMPA_SAMPLE_RATE,
    latencyHint: 'interactive'
  });
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    if (ctx.state === 'suspended') await ctx.resume();

    const [wasm, voiceWeights, isolationWeights] = await Promise.all([
      fetchAsset(wasmUrl),
      fetchAsset(voiceWeightsUrl),
      // isolation is optional: without its weights everything else still works
      fetchAsset(isolationWeightsUrl).catch(() => undefined),
      ensureVozLimpaWorkletLoaded(ctx)
    ]);

    const node = new AudioWorkletNode(ctx, VOZLIMPA_WORKLET_NAME, {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
      processorOptions: {
        wasm,
        voiceWeights,
        isolationWeights,
        config,
        maxLoad: VOZLIMPA_MAX_LOAD
      }
    });

    await new Promise<void>((resolve, reject) => {
      timer = setTimeout(
        () => reject(new Error('voz limpa initialization timed out')),
        VOZLIMPA_READY_TIMEOUT_MS
      );

      node.onprocessorerror = () =>
        reject(new Error('voz limpa processor crashed'));
      node.port.onmessage = ({ data }: MessageEvent) => {
        if (data.type === 'ready') {
          voiceLogger.info('mic: voz limpa ready', data);
          resolve();
        } else if (data.type === 'error') {
          reject(new Error(data.message));
        } else if (data.type === 'overload') {
          voiceLogger.warn('mic: voz limpa overloaded', data);
          toast.warning(
            i18n.t(
              data.action === 'isolation-off'
                ? 'settings:voiceFilterIsolationOff'
                : 'settings:voiceFilterBypassed'
            ),
            { id: 'vozlimpa-overload' }
          );
        }
      };
    });

    const source = ctx.createMediaStreamSource(inputStream);
    const destination = ctx.createMediaStreamDestination();

    source.connect(node).connect(destination);

    const [outputTrack] = destination.stream.getAudioTracks();

    if (!outputTrack) throw new Error('voz limpa produced no output track');

    ctx.addEventListener('statechange', () => {
      if (ctx.state !== 'closed') return;

      node.port.postMessage({ type: 'dispose' });
      outputTrack.stop();
    });

    return { outputTrack, contexts: [ctx], node };
  } catch (error) {
    await ctx.close();
    throw error;
  } finally {
    clearTimeout(timer);
  }
};

export { createVozLimpaChain, postVozLimpaConfig };

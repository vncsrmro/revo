import { voiceLogger } from '@/helpers/browser-logger';
import { i18n } from '@/i18n';
import type { DeepFilterNetAudioWorkletHandle } from '@workadventure/noise-suppression/deepfilternet';
import { toast } from 'sonner';
import { isAudioWorkletSupported } from './create-worklet-loader';

export const createDeepFilterChain = async (inputStream: MediaStream) => {
  if (!isAudioWorkletSupported()) {
    throw new Error('AudioWorklet is not supported in this browser');
  }

  const ctx = new AudioContext({
    sampleRate: 48000,
    latencyHint: 'interactive'
  });
  let worklet: DeepFilterNetAudioWorkletHandle | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const source = ctx.createMediaStreamSource(inputStream);
  const destination = ctx.createMediaStreamDestination();
  let bypassed = false;

  const bypass = (reason: unknown) => {
    if (bypassed || ctx.state === 'closed') return;
    bypassed = true;
    source.disconnect();
    worklet?.dispose();
    source.connect(destination);
    voiceLogger.warn(
      'mic: DeepFilterNet bypassed to preserve continuous audio',
      { reason }
    );
    toast.warning(i18n.t('settings:deepFilterBypassed'), {
      id: 'deepfilter-bypass'
    });
  };

  const initialize = async () => {
    const { createDeepFilterNetAudioWorklet } =
      await import('@workadventure/noise-suppression/deepfilternet');
    worklet = await createDeepFilterNetAudioWorklet(ctx, {
      speechAttenuationDb: 25,
      // equal attenuation disables the additional lookahead gate for lower latency
      pauseAttenuationDb: 25,
      postGain: false,
      bypassUntilReady: true,
      maxLoad: 0.5,
      onOverload: bypass,
      onLoadReport: (report) =>
        voiceLogger.info('mic: DeepFilterNet processing load', report)
    });
    if (ctx.state === 'closed') {
      worklet.dispose();
      throw new Error('DeepFilterNet initialization was cancelled');
    }
    await worklet.ready;
  };

  try {
    if (ctx.state === 'suspended') await ctx.resume();
    await Promise.race([
      initialize(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('DeepFilterNet initialization timed out')),
          30000
        );
      })
    ]);
    if (!worklet) throw new Error('DeepFilterNet did not initialize');
    const node = worklet.node;
    node.onprocessorerror = bypass;
    node.port.addEventListener('message', (event: MessageEvent) => {
      if (event.data?.type === 'error') bypass(event.data.message);
    });
    source.connect(node);
    node.connect(destination);
    const [outputTrack] = destination.stream.getAudioTracks();
    if (!outputTrack) throw new Error('DeepFilterNet produced no output track');
    ctx.addEventListener('statechange', () => {
      if (ctx.state === 'closed') {
        source.disconnect();
        worklet?.dispose();
        destination.stream.getTracks().forEach((track) => track.stop());
      }
    });
    return { outputTrack, contexts: [ctx] };
  } catch (error) {
    worklet?.dispose();
    source.disconnect();
    destination.stream.getTracks().forEach((track) => track.stop());
    await ctx.close();
    throw error;
  } finally {
    clearTimeout(timer);
  }
};

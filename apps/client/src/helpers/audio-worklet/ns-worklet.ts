import { createDtlnChain } from '@/helpers/audio-worklet/dtln-worklet';
import { createRnnoiseChain } from '@/helpers/audio-worklet/rnnoise-worklet';
import { voiceLogger } from '@/helpers/browser-logger';
import { i18n } from '@/i18n';
import { NoiseSuppression, type TVoiceFilterConfig } from '@/types';
import { toast } from 'sonner';
import { createDeepFilterChain } from './deepfilter-worklet';
import { createVozLimpaChain } from './vozlimpa-worklet';

export type TNsChain = {
  outputTrack: MediaStreamTrack;
  contexts: AudioContext[];
  // only set when the filter accepts live configuration
  node?: AudioWorkletNode;
};

const createNsChain = async (
  noiseSuppression: NoiseSuppression,
  stream: MediaStream,
  voiceFilter: TVoiceFilterConfig
): Promise<TNsChain> => {
  switch (noiseSuppression) {
    case NoiseSuppression.VOZLIMPA:
      try {
        return await createVozLimpaChain(stream, voiceFilter);
      } catch (error) {
        voiceLogger.warn(
          'mic: voz limpa unavailable, falling back to RNNoise',
          {
            error
          }
        );
        toast.warning(i18n.t('settings:voiceFilterFallback'), {
          id: 'vozlimpa-fallback'
        });
        return createRnnoiseChain(stream);
      }
    case NoiseSuppression.DEEPFILTER:
      toast.loading(i18n.t('settings:deepFilterLoading'), {
        id: 'deepfilter-loading'
      });
      try {
        return await createDeepFilterChain(stream);
      } catch (error) {
        voiceLogger.warn(
          'mic: DeepFilterNet unavailable, falling back to RNNoise',
          { error }
        );
        toast.warning(i18n.t('settings:deepFilterFallback'), {
          id: 'deepfilter-fallback'
        });
        return createRnnoiseChain(stream);
      } finally {
        toast.dismiss('deepfilter-loading');
      }
    case NoiseSuppression.DTLN:
      return createDtlnChain(stream);
    case NoiseSuppression.RNNOISE:
      return createRnnoiseChain(stream);
    default:
      throw new Error(`no ns chain for ${noiseSuppression}`);
  }
};

export { createNsChain };

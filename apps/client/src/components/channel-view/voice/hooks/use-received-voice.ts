import { createVozLimpaChain } from '@/helpers/audio-worklet/vozlimpa-worklet';
import { DEFAULT_VOICE_FILTER_CONFIG } from '@/helpers/microphone-profile';
import i18n from 'i18next';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

type TFilteredVoice = { source: MediaStream; output: MediaStream };

export const useReceivedVoice = (
  source: MediaStream | undefined,
  enabled: boolean
) => {
  const [filtered, setFiltered] = useState<TFilteredVoice>();

  useEffect(() => {
    if (!enabled || !source) return;
    let active = true;
    let dispose: (() => void) | undefined;

    const failed = () => {
      if (!active) return;
      active = false;
      dispose?.();
      setFiltered(undefined);
      toast.warning(i18n.t('topbar:receivedFilterFailed'));
    };

    const start = async () => {
      const { outputTrack, contexts, node } = await createVozLimpaChain(
        source,
        {
          ...DEFAULT_VOICE_FILTER_CONFIG,
          leveling: false
        }
      );
      dispose = () => {
        node.onprocessorerror = null;
        outputTrack.removeEventListener('ended', failed);
        outputTrack.stop();
        for (const context of contexts) {
          if (context.state !== 'closed') context.close();
        }
      };
      if (!active) {
        dispose();
        return;
      }
      node.onprocessorerror = failed;
      outputTrack.addEventListener('ended', failed);
      setFiltered({ source, output: new MediaStream([outputTrack]) });
    };
    start().catch(failed);
    return () => {
      active = false;
      dispose?.();
      setFiltered(undefined);
    };
  }, [enabled, source]);

  return enabled && filtered && filtered.source === source
    ? filtered.output
    : source;
};

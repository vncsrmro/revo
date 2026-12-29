import { createVozLimpaChain } from '@/helpers/audio-worklet/vozlimpa-worklet';
import { DEFAULT_VOICE_FILTER_CONFIG } from '@/helpers/microphone-profile';
import { keepRemoteAudioActive } from '@/helpers/remote-playback';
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
    let keepAlive: ReturnType<typeof keepRemoteAudioActive> | undefined;
    let dispose: (() => void) | undefined;

    const release = () => {
      keepAlive?.release();
      keepAlive = undefined;
      dispose?.();
      dispose = undefined;
    };

    const failed = () => {
      if (!active) return;
      active = false;
      release();
      setFiltered(undefined);
      toast.warning(i18n.t('topbar:receivedFilterFailed'));
    };

    const start = async () => {
      keepAlive = keepRemoteAudioActive(source);
      await keepAlive.started;
      if (!active) return;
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
      release();
      setFiltered(undefined);
    };
  }, [enabled, source]);

  return enabled && filtered && filtered.source === source
    ? filtered.output
    : source;
};

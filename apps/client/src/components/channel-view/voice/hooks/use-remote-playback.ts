import { applyAudioOutputDevice } from '@/helpers/audio-output';
import { createPlayback, type TPlayback } from '@/helpers/remote-playback';
import i18n from 'i18next';
import { useEffect, useRef, type RefObject } from 'react';
import { toast } from 'sonner';

export const useRemotePlayback = (
  ref: RefObject<HTMLAudioElement | null>,
  stream: MediaStream | undefined,
  { volume, master, muted, limit, presence, playbackId }: TPlayback
) => {
  const routing = useRef(Promise.resolve());
  const player = useRef<ReturnType<typeof createPlayback> | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!stream || !el) return;
    const playback = createPlayback(el, stream, () => {
      toast.warning(i18n.t('topbar:playbackFailed'), { id: 'playback-failed' });
    });
    player.current = playback;
    return () => {
      playback.dispose();
      player.current = null;
    };
  }, [ref, stream]);

  useEffect(() => {
    if (!stream) return;
    player.current?.update({ volume, master, muted, limit, presence });
  }, [ref, stream, volume, master, muted, limit, presence]);

  useEffect(() => {
    const el = ref.current;
    if (!stream || !el) return;
    let active = true;
    const refresh = () => {
      routing.current = routing.current.then(async () => {
        if (active) await applyAudioOutputDevice(el, playbackId ?? 'default');
      });
    };
    refresh();
    return () => {
      active = false;
    };
  }, [ref, stream, playbackId]);
};

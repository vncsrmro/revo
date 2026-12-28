import {
  setActiveFullscreenPluginId,
  setDmsOpen
} from '@/features/server/actions';
import { setSelectedChannelId } from '@/features/server/channels/actions';
import { setThreadsOpen } from '@/features/server/threads/actions';
import { useVoice } from '@/features/server/voice/hooks';
import { StreamKind } from '@sharkord/shared';
import { MonitorPlay, MonitorX } from 'lucide-react';
import { useTranslation } from 'react-i18next';

type TWatchScreenButtonProps = {
  userId: number;
  channelId?: number;
  compact?: boolean;
};

export const WatchScreenButton = ({
  userId,
  channelId,
  compact = false
}: TWatchScreenButtonProps) => {
  const { t } = useTranslation('common');
  const {
    remoteUserStreams,
    isStreamPaused,
    isStreamUnplayable,
    setStreamPaused
  } = useVoice();
  const ready = !!remoteUserStreams[userId]?.screen;
  const watching = ready && !isStreamPaused(userId, StreamKind.SCREEN);
  const sidebar = channelId !== undefined;
  if (watching && !sidebar) return null;
  let label = watching ? t('stopWatchingScreen') : t('watchScreen');
  if (!ready)
    label = isStreamUnplayable(userId, StreamKind.SCREEN)
      ? t('screenUnavailable')
      : t('screenConnecting');
  const Icon = watching ? MonitorX : MonitorPlay;
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-disabled={!ready}
      className={
        sidebar || compact
          ? 'inline-flex items-center rounded bg-rose-500/20 p-1 text-rose-400 hover:bg-rose-500/40'
          : 'inline-flex items-center gap-1 rounded-md bg-rose-700 px-2 py-1 text-xs font-semibold text-white shadow hover:bg-rose-600'
      }
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!ready) return;
        setStreamPaused(userId, StreamKind.SCREEN, watching);
        if (sidebar && !watching) {
          setDmsOpen(false);
          setThreadsOpen(false);
          setActiveFullscreenPluginId(undefined);
          setSelectedChannelId(channelId);
        }
      }}
    >
      <Icon className="size-4" />
      {!sidebar && !compact && label}
    </button>
  );
};

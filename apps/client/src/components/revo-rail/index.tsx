import { openServerScreen } from '@/features/server-screens/actions';
import { setDmsOpen } from '@/features/server/actions';
import { setSelectedChannelId } from '@/features/server/channels/actions';
import { useCurrentVoiceChannelId } from '@/features/server/channels/hooks';
import { useDmsOpen, usePublicServerSettings } from '@/features/server/hooks';
import { isDesktopApp } from '@/helpers/is-desktop-app';
import { Headphones, MessageSquare, Settings } from 'lucide-react';
import { memo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { RevoBrand } from '../revo-brand';
import { ServerScreen } from '../server-screens/screens';

export const RevoRail = memo(() => {
  const { t } = useTranslation('sidebar');
  const dmsOpen = useDmsOpen();
  const settings = usePublicServerSettings();
  const voiceChannelId = useCurrentVoiceChannelId();
  const openHome = useCallback(() => {
    setDmsOpen(false);
    setSelectedChannelId(undefined);
  }, []);
  const openMessages = useCallback(() => setDmsOpen(true), []);
  const openSettings = useCallback(
    () => openServerScreen(ServerScreen.USER_SETTINGS),
    []
  );
  const openVoice = useCallback(() => {
    setDmsOpen(false);
    if (voiceChannelId) setSelectedChannelId(voiceChannelId);
  }, [voiceChannelId]);

  // The legacy Electron shell has its own rail; the REVO Tauri shell uses this one.
  if (isDesktopApp() && !('__revoDesktop' in window)) return null;

  return (
    <nav className="revo-rail hidden md:flex" aria-label="REVO">
      <button
        type="button"
        title={t('server')}
        aria-label={t('server')}
        aria-pressed={!dmsOpen}
        onClick={openHome}
      >
        <RevoBrand compact />
      </button>
      <span className="revo-rail-divider" />
      {settings?.directMessagesEnabled && (
        <button
          type="button"
          title={t('directMessages')}
          aria-label={t('directMessages')}
          aria-pressed={dmsOpen}
          onClick={openMessages}
        >
          <MessageSquare size={21} />
        </button>
      )}
      {voiceChannelId && (
        <button
          type="button"
          className="revo-rail-voice"
          title={t('voiceConnected')}
          aria-label={t('voiceConnected')}
          onClick={openVoice}
        >
          <Headphones size={22} />
        </button>
      )}
      <button
        type="button"
        className="revo-rail-settings"
        title={t('userSettings')}
        aria-label={t('userSettings')}
        onClick={openSettings}
      >
        <Settings size={21} />
      </button>
    </nav>
  );
});

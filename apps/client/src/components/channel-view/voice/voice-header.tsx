import { VoiceRoomIcon } from '../../voice-room-icon';
import { CallDuration } from '@/components/left-sidebar/call-duration';
import { PluginSlotRenderer } from '@/components/plugin-slot-renderer';
import { ConversationHeaderTarget } from '@/components/top-bar/header-context';
import { useChannelById, useCurrentVoiceChannelId } from '@/features/server/channels/hooks';
import { useVoice } from '@/features/server/voice/hooks';
import { PluginSlot } from '@sharkord/shared';
import { Volume2 } from 'lucide-react';
import { memo, useContext, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

const VoiceHeader = memo(({ channelId }: { channelId: number }) => {
  const target = useContext(ConversationHeaderTarget);
  const channel = useChannelById(channelId);
  const currentChannelId = useCurrentVoiceChannelId();
  const { connectionStatus } = useVoice();
  const { t } = useTranslation('sidebar');
  const pluginProps = useMemo(() => ({ channelId }), [channelId]);
  const ownChannel = currentChannelId === channelId;
  const connected = ownChannel && connectionStatus === 'connected';
  const status = connected ? t('voiceConnected') : connectionStatus === 'connecting' ? t('voiceConnecting') : connectionStatus === 'failed' ? t('voiceFailed') : t('voiceDisconnected');
  const header = (
    <div className="revo-context-header revo-voice-header flex min-w-0 flex-1 items-center gap-3">
      <VoiceRoomIcon channelId={channelId} name={channel?.name}>
        <Volume2 className="size-5 shrink-0 text-[#22c55e]" aria-hidden="true" />
      </VoiceRoomIcon>
      <h1 className="revo-channel-title truncate text-base font-semibold">{channel?.name}</h1>
      {ownChannel && <span className="revo-call-status" data-connected={connected} role="status">
        <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
        <span>{status}</span>
        {connected && <CallDuration channelId={channelId} />}
      </span>}
      <PluginSlotRenderer slotId={PluginSlot.CHANNEL_HEADER} props={pluginProps} />
    </div>
  );
  return target ? createPortal(header, target) : header;
});

export { VoiceHeader };

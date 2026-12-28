import { VoiceRoomIcon } from '../../voice-room-icon';
import { ConversationHeaderTarget } from '@/components/top-bar/header-context';
import { createPortal } from 'react-dom';
import { PluginSlotRenderer } from '@/components/plugin-slot-renderer';
import { toggleChannelMuted } from '@/features/app/actions';
import { useIsChannelMuted } from '@/features/app/hooks';
import { useChannelById } from '@/features/server/channels/hooks';
import { ChannelType, PluginSlot } from '@sharkord/shared';
import { IconButton, Tooltip } from '@sharkord/ui';
import { BellOff, Hash, MessageCircleMore, Volume2, X } from 'lucide-react';
import { memo, useCallback, useContext, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { PinnedMessagesPopover } from './pinned-messages-popover';

type TTextTopbarProps = {
  onScrollToMessage: (messageId: number) => Promise<void>;
  channelId: number;
  onClose?: () => void;
};

const TextTopbar = memo(
  ({ onScrollToMessage, channelId, onClose }: TTextTopbarProps) => {
    const { t } = useTranslation();
    const headerTarget = useContext(ConversationHeaderTarget);
    const channel = useChannelById(channelId);
    const isMuted = useIsChannelMuted(channelId);

    const onUnmuteClick = useCallback(() => {
      toggleChannelMuted(channelId);
    }, [channelId]);

    const pluginProps = useMemo(() => ({ channelId }), [channelId]);

    const info = useMemo(() => {
      if (channel?.isDm) {
        return {
          name: 'Direct Message',
          topic:
            'This is a direct message channel for conversations between you and the recipient.'
        };
      }

      return {
        name: channel?.type === ChannelType.VOICE ? 'Chat da call' : channel?.name,
        topic: channel?.type === ChannelType.VOICE ? channel?.name : channel?.topic
      };
    }, [channel]);

    const getIcon = useCallback(() => {
      if (channel?.isDm) {
        return (
          <MessageCircleMore className="inline-block text-muted-foreground h-4 w-4" />
        );
      }

      if (channel?.type === ChannelType.TEXT) {
        return <VoiceRoomIcon channelId={channelId} name={channel?.name}><Hash className="inline-block text-muted-foreground h-4 w-4" /></VoiceRoomIcon>;
      }

      if (channel?.type === ChannelType.VOICE) {
        return (
          <Volume2 className="inline-block text-muted-foreground h-4 w-4" />
        );
      }

      return null;
    }, [channel, channelId]);

    const header = (
      <div className={headerTarget ? 'revo-context-header flex min-w-0 flex-1 items-center' : 'revo-context-header flex h-14 shrink-0 border-b border-border bg-card px-4'}>
        <div className="flex min-w-0 w-full items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {getIcon()}
            <span className="revo-channel-title font-semibold truncate text-base">{info.name}</span>
            {info.topic && (
              <span className="revo-channel-topic ml-1 border-l border-border pl-3 text-xs text-muted-foreground truncate">
                {info.topic}
              </span>
            )}
          </div>
          <div className="revo-channel-actions flex shrink-0 items-center gap-1">
            <PluginSlotRenderer
              slotId={PluginSlot.CHANNEL_HEADER}
              props={pluginProps}
            />

            {isMuted && (
              <Tooltip content={t('channelMutedTooltip')}>
                <IconButton
                  icon={BellOff}
                  size="sm"
                  variant="ghost"
                  onClick={onUnmuteClick}
                />
              </Tooltip>
            )}
            <PinnedMessagesPopover channelId={channelId} onScrollToMessage={onScrollToMessage} />
            {onClose && (
              <IconButton
                onClick={onClose}
                icon={X}
                variant="ghost"
                size="sm"
              />
            )}
          </div>
        </div>
      </div>
    );
    return headerTarget ? createPortal(header, headerTarget) : header;
  }
);

export { TextTopbar };

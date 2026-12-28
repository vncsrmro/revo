import { VoiceRoomIcon } from '../../voice-room-icon';
import { useChannelById } from '@/features/server/channels/hooks';
import { Hash } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { memo, useCallback } from 'react';
import { Conversation } from './conversation';
import { TextTopbar } from './text-top-bar';

type TChannelProps = {
  channelId: number;
  onClose?: () => void;
};

const TextChannel = memo(({ channelId, onClose }: TChannelProps) => {
  const channel = useChannelById(channelId);
  const { t } = useTranslation('common');
  const renderHeader = useCallback(
    (scrollToMessage: (messageId: number) => Promise<void>) => (
      <TextTopbar
        onScrollToMessage={scrollToMessage}
        channelId={channelId}
        onClose={onClose}
      />
    ),
    [channelId, onClose]
  );

  return <Conversation channelId={channelId} renderHeader={renderHeader} emptyState={
    <div className="flex min-h-48 flex-col items-start justify-end gap-3 pb-6">
      <div className="grid size-14 place-items-center rounded-2xl bg-muted text-violet-300"><VoiceRoomIcon channelId={channelId} name={channel?.name}><Hash className="size-7" /></VoiceRoomIcon></div>
      <h2 className="text-2xl leading-tight">{channel?.isDm ? t('conversationStart') : t('channelStart', { name: channel?.name })}</h2>
      <p className="text-sm text-muted-foreground">{channel?.topic || t('conversationEmpty')}</p>
    </div>
  } />;
});

export { TextChannel };

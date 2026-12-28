import { UserContextMenu } from '@/components/context-menus/user';
import { useDevices } from '@/components/devices-provider/hooks/use-devices';
import { PluginSlotRenderer } from '@/components/plugin-slot-renderer';
import { UserAvatar } from '@/components/user-avatar';
import { UserBanner } from '@/components/user-banner';
import { useStreamVolumeControl } from '@/components/voice-provider/hooks/use-stream-volume-control';
import { useWebRtcSimulcastEnabled } from '@/features/server/hooks';
import type { TVoiceUser } from '@/features/server/types';
import { useIsOwnUser, useUserRoleColor } from '@/features/server/users/hooks';
import {
  useShowUserBannersInVoice,
  useSpeakingState,
  useVoice
} from '@/features/server/voice/hooks';
import { getFileUrl } from '@/helpers/get-file-url';
import { cn } from '@/lib/utils';
import { PluginSlot, StreamKind } from '@sharkord/shared';
import { HeadphoneOff, MicOff, Monitor, Video } from 'lucide-react';
import { memo, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { CardTheme } from './card-theme';
import {
  cardBadgeClass,
  cardControlClass,
  cardControlsClass,
  cardDensity
} from './helpers';
import {
  PinnedCardType,
  type TPinnedCard
} from './hooks/use-pin-card-controller';
import { useStreamVisibility } from './hooks/use-stream-visibility';
import { useVoiceRefs } from './hooks/use-voice-refs';
import { PauseButton } from './pause-button';
import { PausedStreamOverlay } from './paused-stream-overlay';
import { PictureInPictureButton } from './picture-in-picture-button';
import { PinButton } from './pin-button';
import { QualityButton } from './quality-button';
import { VoiceReactions } from './voice-reactions';
import { VolumeButton } from './volume-button';
import { WatchScreenButton } from './watch-screen-button';

type TVoiceUserCardProps = {
  userId: number;
  channelId: number;
  cardId: string;
  onPin: (card: TPinnedCard) => void;
  onUnpin: (cardId: string) => void;
  showPinControls?: boolean;
  voiceUser: TVoiceUser;
  className?: string;
  isPinned?: boolean;
  isAnyCardPinned?: boolean;
};

const VoiceUserCard = memo(
  ({
    userId,
    channelId,
    cardId,
    onPin,
    onUnpin,
    className,
    isPinned = false,
    showPinControls = true,
    voiceUser,
    isAnyCardPinned = false
  }: TVoiceUserCardProps) => {
    const { t } = useTranslation('common');
    const { videoRef, hasVideoStream } = useVoiceRefs(userId);
    const { volumeKey } = useStreamVolumeControl({ type: 'user', userId });
    const { devices } = useDevices();
    const isOwnUser = useIsOwnUser(userId);
    const roleColor = useUserRoleColor(userId);

    useStreamVisibility(
      videoRef,
      userId,
      StreamKind.VIDEO,
      hasVideoStream && !isOwnUser
    );

    const showUserBanners = useShowUserBannersInVoice();
    const webRtcSimulcastEnabled = useWebRtcSimulcastEnabled();
    const { isSimulcastConsumer } = useVoice();
    const { isActivelySpeaking, speakingEffectClass } =
      useSpeakingState(userId);

    const isCompact = isAnyCardPinned && !isPinned;
    const density = cardDensity(isCompact);
    const showQualityControl =
      !isOwnUser && webRtcSimulcastEnabled && hasVideoStream;
    const micTitle = voiceUser.state.serverMuted
      ? t('mutedByModerator')
      : undefined;

    const handlePinToggle = useCallback(() => {
      if (isPinned) {
        onUnpin?.(cardId);
      } else {
        onPin({ id: cardId, type: PinnedCardType.USER, userId: userId });
      }
    }, [isPinned, onPin, onUnpin, cardId, userId]);

    const pluginSlotProps = useMemo(
      () => ({ channelId, userId }),
      [channelId, userId]
    );

    return (
      <UserContextMenu userId={userId}>
        <div
          data-speaking={isActivelySpeaking}
          data-video={hasVideoStream}
          className={cn(
            'revo-voice-user relative size-full rounded-xl',
            isActivelySpeaking && speakingEffectClass,
            className
          )}
        >
          <div
            className={cn(
              'relative bg-card rounded-xl overflow-hidden group/voice-user-card',
              'flex items-center justify-center',
              'size-full',
              'border border-border'
            )}
          >
            {voiceUser.banner && showUserBanners && !hasVideoStream ? (
              <UserBanner
                src={getFileUrl(voiceUser.banner)}
                className="absolute inset-0 size-full rounded blur-sm brightness-50"
              />
            ) : (
              <CardTheme
                profileColor={voiceUser.profileColor}
                hasVideoStream={hasVideoStream}
              />
            )}

            {hasVideoStream && (
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className={cn(
                  'absolute inset-0 w-full h-full object-contain',
                  isOwnUser && devices.mirrorOwnVideo && '-scale-x-100'
                )}
              />
            )}
            {hasVideoStream && !isOwnUser && (
              <PausedStreamOverlay streamId={userId} kind={StreamKind.VIDEO} />
            )}
            {!hasVideoStream && (
              <UserAvatar
                userId={userId}
                className={cn(
                  'pointer-events-none',
                  isPinned
                    ? 'w-16 h-16 md:w-20 md:h-20 lg:w-32 lg:h-32'
                    : isCompact
                      ? 'size-8 -translate-y-2 text-xs'
                      : 'size-16 md:size-20'
                )}
                showStatusBadge={false}
              />
            )}

            <VoiceReactions userId={userId} isCompact={isCompact} />

            <div
              className={cn(
                'absolute top-0 left-0 z-10 flex items-center gap-1',
                density.inset
              )}
            >
              {voiceUser.state.sharingScreen && !isOwnUser && (
                <WatchScreenButton userId={userId} compact={isCompact} />
              )}
              <PluginSlotRenderer
                slotId={PluginSlot.VOICE_USER_CARD}
                props={pluginSlotProps}
              />
            </div>

            <div
              className={cn(
                'revo-user-actions absolute top-0 right-0 z-10 justify-end',
                density.inset,
                'flex',
                'has-[[data-state=open]]:flex'
              )}
            >
              <div className={cardControlsClass(isCompact)}>
                {!isOwnUser && (
                  <VolumeButton
                    volumeKey={volumeKey}
                    size={density.icon}
                    className={cardControlClass()}
                  />
                )}
                {hasVideoStream && !isOwnUser && (
                  <PauseButton
                    streamId={userId}
                    kind={StreamKind.VIDEO}
                    size={density.icon}
                    className={cardControlClass()}
                  />
                )}
                {showQualityControl && (
                  <QualityButton
                    streamId={userId}
                    kind={StreamKind.VIDEO}
                    disabled={!isSimulcastConsumer(userId, StreamKind.VIDEO)}
                    size={density.icon}
                    className={cardControlClass()}
                  />
                )}
                {hasVideoStream && (
                  <PictureInPictureButton
                    videoRef={videoRef}
                    size={density.icon}
                    className={cardControlClass()}
                  />
                )}
                {showPinControls && (
                  <PinButton
                    isPinned={isPinned}
                    handlePinToggle={handlePinToggle}
                    size={density.icon}
                  />
                )}
              </div>
            </div>

            <div
              className={cn(
                'revo-voice-user-label absolute bottom-0 left-0 right-0 flex justify-center',
                density.inset
              )}
            >
              <div className={cn(cardBadgeClass(isCompact))}>
                {voiceUser.state.micMuted && !voiceUser.state.soundMuted && (
                  <span title={micTitle}>
                    <MicOff
                      className={cn(
                        'shrink-0 size-3',
                        voiceUser.state.serverMuted
                          ? 'text-orange-400/80'
                          : 'text-red-400/80'
                      )}
                      fill="currentColor"
                    />
                  </span>
                )}
                {voiceUser.state.soundMuted && (
                  <HeadphoneOff
                    className="text-red-400/80 size-3"
                    fill="currentColor"
                  />
                )}
                {voiceUser.state.webcamEnabled && (
                  <Video className="text-white/80 size-3" fill="currentColor" />
                )}
                {voiceUser.state.sharingScreen && (
                  <Monitor className="text-white/80 size-3" />
                )}
                <p
                  className={cn(
                    'block truncate leading-none font-semibold',
                    density.label
                  )}
                  title={voiceUser.name}
                  style={roleColor ? { color: roleColor } : undefined}
                >
                  {voiceUser.name}
                </p>
              </div>
            </div>
          </div>
        </div>
      </UserContextMenu>
    );
  }
);

VoiceUserCard.displayName = 'VoiceUserCard';

export { VoiceUserCard };

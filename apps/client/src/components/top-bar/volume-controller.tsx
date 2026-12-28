import { UserAvatar } from '@/components/user-avatar';
import {
  useVolumeControl,
  type TVolumeKey
} from '@/components/voice-provider/volume-control-context';
import { useVoiceUsersByChannelId } from '@/features/server/hooks';
import { useOwnUserId, useUserById } from '@/features/server/users/hooks';
import { useVoiceChannelAudioExternalStreams } from '@/features/server/voice/hooks';
import {
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Slider,
  Tooltip
} from '@sharkord/ui';
import { Headphones, Monitor, Volume2, VolumeX } from 'lucide-react';
import { memo, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { PlaybackLevel } from './playback-level';

type AudioStreamControlProps = {
  userId?: number;
  volumeKey: TVolumeKey;
  name: string;
  type: AudioStreamType;
};

type VolumeControllerProps = {
  channelId: number;
};

enum AudioStreamType {
  Voice = 0,
  External = 1,
  ScreenShare = 2
}

type AudioStream = {
  volumeKey: TVolumeKey;
  userId?: number;
  name: string;
  type: AudioStreamType;
};

const AudioStreamControl = memo(
  ({ userId, volumeKey, type, name }: AudioStreamControlProps) => {
    const user = useUserById(userId || 0);
    const { t } = useTranslation('topbar');
    const { volumes, getVolume, setVolume, toggleMute } = useVolumeControl();
    const volume = getVolume(volumeKey);
    const filterKey = 'vozlimpa-' + volumeKey;
    const eqKey = 'presence-' + volumeKey;
    const presence = volumes[eqKey] ?? 0;
    const isMuted = volume === 0;

    return (
      <div>
        <div className="flex items-center gap-3 py-2">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            {userId && user ? (
              <UserAvatar userId={user.id} className="h-6 w-6" />
            ) : (
              <div className="h-6 w-6 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
                <Headphones className="h-3 w-3 text-muted-foreground" />
              </div>
            )}
            <span className="text-sm truncate flex-1">{name}</span>
            {type === AudioStreamType.ScreenShare && (
              <Monitor className="h-3 w-3 text-muted-foreground" />
            )}
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => toggleMute(volumeKey)}
              className="h-6 w-6 p-0"
            >
              {isMuted ? (
                <VolumeX className="h-4 w-4 text-muted-foreground" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </Button>

            <div className="w-24">
              <Slider
                value={[volume]}
                onValueChange={(values) => setVolume(volumeKey, values[0] || 0)}
                min={0}
                max={200}
                step={1}
                className="cursor-pointer"
              />
            </div>

            <span className="text-xs text-muted-foreground w-8 text-right">
              {volume}%
            </span>
          </div>
        </div>
        {type === AudioStreamType.Voice && (
          <>
            <label className="flex cursor-pointer items-center gap-2 pb-2 text-xs">
              <input
                type="checkbox"
                checked={volumes[filterKey] === 1}
                onChange={(event) =>
                  setVolume(filterKey, event.target.checked ? 1 : 0)
                }
                aria-label={t('receivedFilter') + ' · ' + name}
              />
              {t('receivedFilter')}
            </label>
            <details className="text-xs text-muted-foreground pb-2">
              <summary className="cursor-pointer">
                {t('presence')} · {presence} dB
              </summary>
              <input
                type="range"
                aria-label={t('presence') + ' ' + name}
                className="w-full"
                min={-6}
                max={6}
                step={1}
                value={presence}
                onChange={(event) =>
                  setVolume(eqKey, event.target.valueAsNumber)
                }
              />
            </details>
          </>
        )}
      </div>
    );
  }
);

const VolumeController = memo(({ channelId }: VolumeControllerProps) => {
  const { t } = useTranslation('topbar');
  const voiceUsers = useVoiceUsersByChannelId(channelId);
  const externalAudioStreams = useVoiceChannelAudioExternalStreams(channelId);
  const {
    volumes,
    getVolume,
    setVolume,
    getUserVolumeKey,
    getUserScreenVolumeKey,
    getExternalVolumeKey
  } = useVolumeControl();
  const ownUserId = useOwnUserId();
  const master = getVolume('voice-master');
  const audioStreams = useMemo(() => {
    const streams: AudioStream[] = [];

    voiceUsers.forEach((voiceUser) => {
      if (voiceUser.id === ownUserId) return;

      streams.push({
        volumeKey: getUserVolumeKey(voiceUser.id),
        userId: voiceUser.id,
        name: voiceUser.name,
        type: AudioStreamType.Voice
      });

      if (voiceUser.state.sharingScreen) {
        streams.push({
          volumeKey: getUserScreenVolumeKey(voiceUser.id),
          userId: voiceUser.id,
          name: voiceUser.name,
          type: AudioStreamType.ScreenShare
        });
      }
    });

    externalAudioStreams.forEach((stream) => {
      streams.push({
        volumeKey: getExternalVolumeKey(stream.pluginId, stream.key),
        name: stream.title || t('externalAudio'),
        type: AudioStreamType.External
      });
    });

    return streams;
  }, [
    voiceUsers,
    externalAudioStreams,
    ownUserId,
    getUserVolumeKey,
    getUserScreenVolumeKey,
    getExternalVolumeKey,
    t
  ]);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          aria-label={t('volumeControls')}
          className="h-6 px-2 transition-all duration-200 ease-in-out"
        >
          <Tooltip content={t('volumeControls')} asChild={false}>
            <Volume2 className="w-4 h-4" />
          </Tooltip>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-96 max-w-[95vw] max-h-[80vh] overflow-y-auto"
      >
        <div className="space-y-2">
          <div className="flex items-center justify-between mb-3">
            <h4 className="font-medium text-sm">{t('audioControls')}</h4>
            <span className="text-xs text-muted-foreground">
              {t('stream', { count: audioStreams.length })}
            </span>
          </div>

          <PlaybackLevel />
          <div className="space-y-2 border-b pb-3 text-xs">
            <div className="flex justify-between">
              <span>{t('voiceMaster')}</span>
              <span>{master}%</span>
            </div>
            <Slider
              aria-label={t('voiceMaster')}
              value={[master]}
              onValueChange={([v]) => setVolume('voice-master', v ?? 100)}
              min={0}
              max={100}
              step={1}
            />
            <label className="flex gap-2">
              <input
                type="checkbox"
                checked={volumes['voice-limit'] === 1}
                onChange={(e) =>
                  setVolume('voice-limit', Number(e.target.checked))
                }
              />
              {t('limit')}
            </label>
          </div>
          <div className="space-y-1 max-h-96 overflow-y-auto">
            {audioStreams.map((stream) => (
              <AudioStreamControl
                key={stream.volumeKey}
                userId={stream.userId}
                volumeKey={stream.volumeKey}
                name={stream.name}
                type={stream.type}
              />
            ))}
            {audioStreams.length === 0 && (
              <div className="text-sm text-muted-foreground py-4 text-center">
                {t('noRemoteAudioStreams')}
              </div>
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
});

export { VolumeController };

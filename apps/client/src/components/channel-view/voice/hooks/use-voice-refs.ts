import { useDevices } from '@/components/devices-provider/hooks/use-devices';
import { useVolumeControl } from '@/components/voice-provider/volume-control-context';
import { useIsOwnUser } from '@/features/server/users/hooks';
import { useVoice } from '@/features/server/voice/hooks';
import { StreamKind } from '@sharkord/shared';
import { useEffect, useMemo } from 'react';
import { useReceivedVoice } from './use-received-voice';
import { useRemotePlayback } from './use-remote-playback';

const useVoiceRefs = (
  remoteId: number,
  externalStream?: { pluginId: string; streamKey: string },
  owner?: 'voice' | 'screen' | 'external'
) => {
  const isExternalStream = !!externalStream;
  const {
    remoteUserStreams,
    externalStreams,
    localVideoStream,
    localScreenShareStream,
    ownVoiceState,
    isStreamUnplayable,
    getOrCreateRefs
  } = useVoice();
  // an external stream has no owner, and its id is not from the user id space
  const isOwnUser = useIsOwnUser(isExternalStream ? null : remoteId);
  const {
    volumes,
    getVolume,
    getUserVolumeKey,
    getUserScreenVolumeKey,
    getExternalVolumeKey
  } = useVolumeControl();
  const { devices } = useDevices();

  const {
    videoRef,
    audioRef,
    screenShareRef,
    screenShareAudioRef,
    externalAudioRef,
    externalVideoRef
  } = getOrCreateRefs(remoteId, isExternalStream);

  const videoStream = useMemo(() => {
    if (isOwnUser) return localVideoStream;

    return remoteUserStreams[remoteId]?.[StreamKind.VIDEO];
  }, [remoteUserStreams, remoteId, isOwnUser, localVideoStream]);

  const audioStream = useMemo(() => {
    if (isOwnUser) return undefined;

    return remoteUserStreams[remoteId]?.[StreamKind.AUDIO];
  }, [remoteUserStreams, remoteId, isOwnUser]);

  const screenShareStream = useMemo(() => {
    if (isOwnUser) return localScreenShareStream;

    return remoteUserStreams[remoteId]?.[StreamKind.SCREEN];
  }, [remoteUserStreams, remoteId, isOwnUser, localScreenShareStream]);

  const screenShareAudioStream = useMemo(() => {
    if (isOwnUser) return undefined;

    return remoteUserStreams[remoteId]?.[StreamKind.SCREEN_AUDIO];
  }, [remoteUserStreams, remoteId, isOwnUser]);

  const externalAudioStream = useMemo(
    () => externalStreams[remoteId]?.audioStream,
    [externalStreams, remoteId]
  );

  const externalVideoStream = useMemo(
    () => externalStreams[remoteId]?.videoStream,
    [externalStreams, remoteId]
  );

  const voiceKey = getUserVolumeKey(remoteId);
  const screenKey = getUserScreenVolumeKey(remoteId);
  const externalKey = externalStream
    ? getExternalVolumeKey(externalStream.pluginId, externalStream.streamKey)
    : null;
  const isVoice = owner === 'voice';
  const isScreen = owner === 'screen';
  const receivedVoice = useReceivedVoice(
    audioStream,
    isVoice && volumes['vozlimpa-' + voiceKey] === 1
  );
  let stream = externalAudioStream;
  let ref = externalAudioRef;
  let volume = externalKey ? getVolume(externalKey) : 100;
  if (isVoice) {
    stream = receivedVoice;
    ref = audioRef;
    volume = getVolume(voiceKey);
  }
  if (isScreen) {
    // audio may arrive before the card mounts its media elements.
    const visible =
      screenShareStream || isStreamUnplayable(remoteId, StreamKind.SCREEN);
    stream = visible ? screenShareAudioStream : undefined;
    ref = screenShareAudioRef;
    volume = getVolume(screenKey);
  }
  useRemotePlayback(ref, owner ? stream : undefined, {
    volume,
    muted: ownVoiceState.soundMuted,
    playbackId: devices.playbackId,
    master: isVoice ? getVolume('voice-master') : 100,
    presence: isVoice ? (volumes['presence-' + voiceKey] ?? 0) : 0,
    limit: isVoice && volumes['voice-limit'] === 1
  });
  useEffect(() => {
    if (!videoStream || !videoRef.current) return;

    videoRef.current.srcObject = videoStream;
  }, [videoStream, videoRef]);

  useEffect(() => {
    if (!screenShareStream || !screenShareRef.current) return;

    if (screenShareRef.current.srcObject !== screenShareStream) {
      screenShareRef.current.srcObject = screenShareStream;
    }
  }, [screenShareStream, screenShareRef]);

  useEffect(() => {
    if (!externalVideoStream || !externalVideoRef.current) return;

    if (externalVideoRef.current.srcObject !== externalVideoStream) {
      externalVideoRef.current.srcObject = externalVideoStream;
    }
  }, [externalVideoStream, externalVideoRef]);

  return {
    videoRef,
    audioRef,
    screenShareRef,
    screenShareAudioRef,
    externalAudioRef,
    externalVideoRef,
    hasAudioStream: !!audioStream,
    hasVideoStream: !!videoStream,
    hasScreenShareStream: !!screenShareStream,
    hasScreenShareAudioStream: !!screenShareAudioStream,
    hasExternalAudioStream: !!externalAudioStream,
    hasExternalVideoStream: !!externalVideoStream
  };
};

export { useVoiceRefs };

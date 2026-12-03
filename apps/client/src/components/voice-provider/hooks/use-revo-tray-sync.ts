import { useAudioLevel } from '@/components/channel-view/voice/hooks/use-audio-level';
import { useCurrentVoiceChannelId } from '@/features/server/channels/hooks';
import { useOwnVoiceState } from '@/features/server/voice/hooks';
import { useEffect } from 'react';

type TRevoDesktopWindow = Window & {
  __revoDesktop?: {
    updateVoiceTrayState?: (state: {
      inVoice: boolean;
      speaking: boolean;
      micMuted: boolean;
      soundMuted: boolean;
    }) => void;
  };
};

const useRevoTraySync = (localAudioStream: MediaStream | undefined) => {
  const currentVoiceChannelId = useCurrentVoiceChannelId();
  const ownVoiceState = useOwnVoiceState();
  const { isSpeaking } = useAudioLevel(localAudioStream);

  useEffect(() => {
    const inVoice = Boolean(currentVoiceChannelId);
    const micMuted = Boolean(ownVoiceState.micMuted);
    const soundMuted = Boolean(ownVoiceState.soundMuted);
    const speaking = inVoice && !micMuted && !soundMuted && Boolean(isSpeaking);

    (window as TRevoDesktopWindow).__revoDesktop?.updateVoiceTrayState?.({
      inVoice,
      speaking,
      micMuted,
      soundMuted
    });
  }, [
    currentVoiceChannelId,
    ownVoiceState.micMuted,
    ownVoiceState.soundMuted,
    isSpeaking
  ]);
};

export { useRevoTraySync };

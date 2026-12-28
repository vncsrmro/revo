import { usePushToTalkActive } from '@/features/app/hooks';
import { useCurrentVoiceChannelId } from '@/features/server/channels/hooks';
import { ownVoiceStateSelector } from '@/features/server/voice/selectors';
import { store } from '@/features/store';
import { useHotkeyAction } from '@/hooks/use-hotkeys';
import { CoreHotkeyAction } from '@/lib/hotkeys/actions';
import type { THotkeyPhase } from '@/lib/hotkeys/types';
import { useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

type TUseVoiceHotkeysParams = {
  toggleMic: () => Promise<void>;
  toggleSound: () => Promise<void>;
};

const MAX_RECONCILE_ATTEMPTS = 4;

let pttAudioCtx: AudioContext | null = null;
const playPttTone = (open: boolean) => {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!pttAudioCtx) {
      pttAudioCtx = new AudioCtx();
    }
    if (pttAudioCtx.state === 'suspended') {
      void pttAudioCtx.resume();
    }
    const now = pttAudioCtx.currentTime;
    const osc = pttAudioCtx.createOscillator();
    const gain = pttAudioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(open ? 660 : 440, now);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain);
    gain.connect(pttAudioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  } catch {
    // ignore audio feedback errors
  }
};

const useVoiceHotkeys = ({
  toggleMic,
  toggleSound
}: TUseVoiceHotkeysParams) => {
  const { t } = useTranslation('settings');
  const currentVoiceChannelId = useCurrentVoiceChannelId();
  const isPushToTalk = usePushToTalkActive();

  const toggleMicRef = useRef(toggleMic);
  const wantMicMutedRef = useRef(true);
  const isReconcilingRef = useRef(false);
  const prevPushToTalkRef = useRef(isPushToTalk);

  toggleMicRef.current = toggleMic;

  // toggleMic ignores a call while a previous one is still in flight, so a quick
  // release would be lost and leave the mic open. this keeps toggling until the
  // mic matches what the key says, reading the store because the closures
  // captured by toggleMic go stale during the awaits
  const reconcileMic = useCallback(async () => {
    if (isReconcilingRef.current) {
      return;
    }

    isReconcilingRef.current = true;

    try {
      for (let attempt = 0; attempt < MAX_RECONCILE_ATTEMPTS; attempt++) {
        const { micMuted: before } = ownVoiceStateSelector(store.getState());

        if (before === wantMicMutedRef.current) {
          break;
        }

        await toggleMicRef.current();

        const { micMuted: after } = ownVoiceStateSelector(store.getState());

        // the toggle was refused (deafened, or busy elsewhere): retrying cannot help
        if (after === before) {
          break;
        }
      }
    } finally {
      isReconcilingRef.current = false;
    }
  }, []);

  // push to talk keeps the mic closed unless the key is held;
  // when leaving push to talk mode, unmute so the user is never stuck muted
  useEffect(() => {
    const wasPtt = prevPushToTalkRef.current;
    prevPushToTalkRef.current = isPushToTalk;

    if (!currentVoiceChannelId) {
      return;
    }

    if (isPushToTalk) {
      wantMicMutedRef.current = true;
      void reconcileMic();
    } else if (wasPtt) {
      wantMicMutedRef.current = false;
      void reconcileMic();
    }
  }, [isPushToTalk, currentVoiceChannelId, reconcileMic]);

  const handleToggleMic = useCallback(() => {
    const { micMuted } = ownVoiceStateSelector(store.getState());
    wantMicMutedRef.current = !micMuted;
    void toggleMic();
  }, [toggleMic]);

  const handleToggleSound = useCallback(() => {
    toggleSound();
  }, [toggleSound]);

  const handlePushToTalk = useCallback(
    (phase: THotkeyPhase) => {
      if (!currentVoiceChannelId) return;
      const shouldMute = phase === 'up';
      if (wantMicMutedRef.current !== shouldMute) {
        playPttTone(!shouldMute);
      }
      wantMicMutedRef.current = shouldMute;
      void reconcileMic();
    },
    [currentVoiceChannelId, reconcileMic]
  );

  useHotkeyAction(
    {
      id: CoreHotkeyAction.TOGGLE_MIC,
      label: t('hotkeyToggleMic'),
      mode: 'press'
    },
    handleToggleMic
  );

  useHotkeyAction(
    {
      id: CoreHotkeyAction.TOGGLE_SOUND,
      label: t('hotkeyToggleSound'),
      mode: 'press'
    },
    handleToggleSound
  );

  useHotkeyAction(
    {
      id: CoreHotkeyAction.PUSH_TO_TALK,
      label: t('hotkeyPushToTalk'),
      mode: 'hold'
    },
    handlePushToTalk,
    isPushToTalk
  );
};

export { useVoiceHotkeys };

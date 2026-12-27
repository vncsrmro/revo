import { NoiseSuppression, type TVoiceFilterConfig } from '@/types';

export const usesCustomNoiseSuppression = (mode: NoiseSuppression) =>
  mode === NoiseSuppression.RNNOISE ||
  mode === NoiseSuppression.DTLN ||
  mode === NoiseSuppression.DEEPFILTER ||
  mode === NoiseSuppression.VOZLIMPA;

// voz limpa has its own pause handling. a fixed threshold in front of it would cut
// whoever steps away from the microphone before the filter can raise their voice
export const supportsNoiseGate = (mode: NoiseSuppression) =>
  mode !== NoiseSuppression.VOZLIMPA;

export const DEFAULT_VOICE_FILTER_CONFIG: TVoiceFilterConfig = {
  strength: 70,
  reach: 65,
  leveling: true,
  isolation: false,
  keepLaughter: true
};

export const getMicrophoneProcessingConstraints = (
  mode: NoiseSuppression,
  autoGainControl: boolean,
  echoCancellation: boolean
): MediaTrackConstraints => ({
  // browser gain runs before the model and can amplify noise and pumping
  autoGainControl: !usesCustomNoiseSuppression(mode) && autoGainControl,
  echoCancellation,
  noiseSuppression: mode === NoiseSuppression.STANDARD,
  sampleRate: { ideal: mode === NoiseSuppression.DTLN ? 16000 : 48000 },
  channelCount: 1
});

export const VOICE_OPUS_OPTIONS = {
  opusStereo: false,
  opusFec: true,
  opusDtx: false,
  opusMaxPlaybackRate: 48000,
  opusMaxAverageBitrate: 96000,
  opusPtime: 20
};

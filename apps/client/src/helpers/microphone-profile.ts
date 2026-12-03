import { NoiseSuppression } from '@/types';

export const usesCustomNoiseSuppression = (mode: NoiseSuppression) =>
  mode === NoiseSuppression.RNNOISE ||
  mode === NoiseSuppression.DTLN ||
  mode === NoiseSuppression.DEEPFILTER;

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

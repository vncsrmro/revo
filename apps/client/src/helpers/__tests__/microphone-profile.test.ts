import { NoiseSuppression } from '@/types';
import { describe, expect, it } from 'bun:test';
import {
  getMicrophoneProcessingConstraints,
  supportsNoiseGate,
  usesCustomNoiseSuppression,
  VOICE_OPUS_OPTIONS
} from '../microphone-profile';

describe('microphone processing profile', () => {
  for (const mode of [
    NoiseSuppression.RNNOISE,
    NoiseSuppression.DTLN,
    NoiseSuppression.DEEPFILTER,
    NoiseSuppression.VOZLIMPA
  ]) {
    it(`does not stack browser gain or denoising on ${mode}`, () => {
      const constraints = getMicrophoneProcessingConstraints(mode, true, true);
      expect(constraints.autoGainControl).toBe(false);
      expect(constraints.noiseSuppression).toBe(false);
      expect(constraints.echoCancellation).toBe(true);
      expect(usesCustomNoiseSuppression(mode)).toBe(true);
    });
  }
  it('preserves browser processing choices without a custom model', () => {
    const standard = getMicrophoneProcessingConstraints(
      NoiseSuppression.STANDARD,
      true,
      false
    );
    expect(standard.autoGainControl).toBe(true);
    expect(standard.noiseSuppression).toBe(true);
    expect(standard.echoCancellation).toBe(false);
    const raw = getMicrophoneProcessingConstraints(
      NoiseSuppression.NONE,
      false,
      true
    );
    expect(raw.autoGainControl).toBe(false);
    expect(raw.noiseSuppression).toBe(false);
  });
  it('requests fullband capture while preserving the DTLN model rate', () => {
    expect(
      getMicrophoneProcessingConstraints(
        NoiseSuppression.DEEPFILTER,
        false,
        true
      ).sampleRate
    ).toEqual({ ideal: 48000 });
    expect(
      getMicrophoneProcessingConstraints(NoiseSuppression.DTLN, false, true)
        .sampleRate
    ).toEqual({ ideal: 16000 });
  });
  it('never puts the fixed gate in front of voz limpa', () => {
    expect(supportsNoiseGate(NoiseSuppression.VOZLIMPA)).toBe(false);
    expect(supportsNoiseGate(NoiseSuppression.RNNOISE)).toBe(true);
    expect(supportsNoiseGate(NoiseSuppression.NONE)).toBe(true);
  });
  it('keeps voice mono with loss recovery and a 20ms packet time', () => {
    expect(VOICE_OPUS_OPTIONS.opusStereo).toBe(false);
    expect(VOICE_OPUS_OPTIONS.opusFec).toBe(true);
    expect(VOICE_OPUS_OPTIONS.opusPtime).toBe(20);
    expect(VOICE_OPUS_OPTIONS.opusMaxAverageBitrate).toBe(96000);
  });
});

import { describe, expect, test } from 'bun:test';
import {
  createPlayback,
  keepRemoteAudioActive,
  limitPeak,
  playbackGain
} from '../remote-playback';

describe('received voice', () => {
  test('master attenuates after individual gain and never amplifies', () => {
    expect(playbackGain(200, 50)).toBe(1);
    expect(playbackGain(250, 130)).toBe(2);
    expect(playbackGain(90, 0)).toBe(0);
    expect(playbackGain(-10, 100)).toBe(0);
    expect(playbackGain(NaN, NaN)).toBe(1);
  });
  test('peak protection is symmetric and leaves quieter speech intact', () => {
    expect(limitPeak(0.5)).toBe(0.5);
    expect(limitPeak(-2)).toBe(-limitPeak(2));
    expect(limitPeak(4)).toBeLessThan(1);
    expect(limitPeak(2)).toBeGreaterThan(limitPeak(0.9));
  });
  test('direct playback, mute and cleanup do not stop the incoming track', () => {
    const stream = {} as MediaStream;
    const el = {
      play: async () => {},
      pause: () => {}
    } as unknown as HTMLAudioElement;
    const options = {
      volume: 150,
      master: 50,
      muted: true,
      presence: 0,
      limit: false
    };
    const playback = createPlayback(el, stream, () => {
      throw Error('unexpected failure');
    });
    playback.update(options);
    expect(el.volume).toBe(0.75);
    expect(el.srcObject).toBe(stream);
    expect(el.muted).toBe(true);
    playback.update({ ...options, muted: false });
    expect(el.muted).toBe(false);
    playback.dispose();
    expect(el.srcObject).toBeNull();
  });
  test('unavailable Web Audio reports failure and respects master attenuation', () => {
    let failures = 0;
    const stream = {} as MediaStream;
    const el = {
      play: async () => {},
      pause: () => {}
    } as unknown as HTMLAudioElement;
    const playback = createPlayback(el, stream, () => failures++);
    playback.update({
      volume: 100,
      master: 40,
      muted: false,
      presence: 3,
      limit: false
    });
    expect(el.volume).toBe(0.4);
    expect(el.srcObject).toBe(stream);
    expect(failures).toBe(1);
    playback.dispose();
  });
});

describe('WebRTC during individual filtering', () => {
  test('keeps each native stream playing silently and releases only its own element', async () => {
    const source = new EventTarget() as MediaStream;
    const other = new EventTarget() as MediaStream;
    const makeElement = () => ({
      muted: false,
      paused: true,
      async play() {
        expect(this.muted).toBe(true);
        this.paused = false;
      },
      pause() {
        this.paused = true;
      }
    });
    const first = makeElement();
    const second = makeElement();
    const a = keepRemoteAudioActive(
      source,
      first as unknown as HTMLAudioElement
    );
    const b = keepRemoteAudioActive(
      other,
      second as unknown as HTMLAudioElement
    );
    await Promise.all([a.started, b.started]);
    expect(first).toMatchObject({
      paused: false,
      muted: true,
      srcObject: source
    });
    a.release();
    expect(first).toMatchObject({ paused: true, srcObject: null });
    expect(second).toMatchObject({
      paused: false,
      muted: true,
      srcObject: other
    });
    b.release();
    expect(second).toMatchObject({ paused: true, srcObject: null });
  });

  test('detaches the native stream when playback throws', () => {
    const el = {
      play() {
        throw Error('blocked');
      },
      pause() {}
    } as unknown as HTMLAudioElement;
    expect(() => keepRemoteAudioActive({} as MediaStream, el)).toThrow(
      'blocked'
    );
    expect(el.srcObject).toBeNull();
  });
});

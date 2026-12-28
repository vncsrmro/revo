import { expect, test } from 'bun:test';
import { musicId } from '../music-metadata';
import { MusicQueue, durationSeconds } from '../music-queue';
const track = {
  id: 'abcdefghijk',
  title: 'Track',
  author: 'Band',
  seconds: 120
};
test('limits sources to ids and public SoundCloud tracks', () => {
  expect(musicId.safeParse('sc:artist/song').success).toBe(true);
  for (const id of [
    'sc:../song',
    'sc:artist/song?key=secret',
    'https://example.com',
    'sc:artist/song/path'
  ])
    expect(musicId.safeParse(id).success).toBe(false);
});
test('synchronizes an elapsed queue and rejects stale commands', () => {
  const queue = new MusicQueue();
  expect(durationSeconds('PT1H2M3S')).toBe(3723);
  expect(durationSeconds('P0D')).toBeNull();
  queue.add(track, 1, 0);
  expect(queue.add(track, 1, 1)).toBe(false);
  queue.add({ ...track, id: 'second' }, 2, 10);
  const token = queue.snapshot(1, 3, 0).entries[0]!.token;
  const state = queue.snapshot(1, 3, 123000);
  expect(state.offset).toBe(3);
  expect(state.entries[0]?.id).toBe('second');
  expect(state.history[0]?.id).toBe(track.id);
  expect(queue.act('vote', token, 1, 1, 123000)).toBe(false);
});
test('only the submitter can remove a track and votes count once', () => {
  const queue = new MusicQueue();
  queue.add({ ...track, seconds: null }, 1, 0);
  const token = queue.snapshot(1, 3, 0).entries[0]!.token;
  expect(queue.act('remove', token, 2, 3, 0)).toBe(false);
  queue.act('vote', token, 1, 3, 0);
  queue.act('vote', token, 1, 3, 0);
  expect(queue.snapshot(1, 3, 0).votes).toBe(1);
  queue.leave(1);
  expect(queue.snapshot(1, 3, 0).votes).toBe(0);
  queue.act('vote', token, 2, 3, 0);
  queue.act('vote', token, 3, 3, 0);
  expect(queue.snapshot(1, 3, 0).entries).toHaveLength(0);
});

import { expect, test } from 'bun:test';
import { externalSearch, parseMusicLink } from '../music';

test('only shares canonical track ids, without tracking parameters', () => {
  expect(
    parseMusicLink('https://music.youtube.com/watch?v=abcdefghijk&list=abc')
  ).toBe('abcdefghijk');
  expect(parseMusicLink('youtu.be/abcdefghijk?t=123')).toBe('abcdefghijk');
  expect(parseMusicLink('https://soundcloud.com/band/track?utm_source=x')).toBe(
    'sc:band/track'
  );
  for (const url of [
    'https://youtube.com.example/watch?v=abcdefghijk',
    'https://soundcloud.com/band/sets/one',
    'https://soundcloud.com/a/b/private',
    'javascript:alert(1)',
    'artist song'
  ])
    expect(parseMusicLink(url)).toBeNull();
});
test('external discovery links encode search terms', () => {
  const links = externalSearch('foo & bar');
  expect(links).toHaveLength(5);
  for (const [, url] of links) expect(url).toEndWith('foo%20%26%20bar');
});

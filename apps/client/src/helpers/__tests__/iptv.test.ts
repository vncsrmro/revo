import { expect, test } from 'bun:test';
import { filterStations, providerPlaylist, readStations } from '../iptv';

test('builds a provider M3U from a domain with port and safely encodes fields', () => {
  const url = new URL(providerPlaylist('tv.example:8443', 'a+b', 'p&? #')!);
  expect(url.origin).toBe('https://tv.example:8443');
  expect(url.pathname).toBe('/get.php');
  expect(url.searchParams.get('password')).toBe('p&? #');
  expect(url.searchParams.get('username')).toBe('a+b');
  expect(url.searchParams.get('type')).toBe('m3u_plus');
});
test('rejects insecure or ambiguous portal addresses', () => {
  for (const base of [
    '',
    'http://tv.example',
    'https://a:b@tv.example',
    'tv.example/file',
    'tv.example?key=value',
    'ftp://tv.example'
  ])
    expect(providerPlaylist(base, 'u', 'p')).toBeNull();
});
test('keeps only display metadata and supports id zero', () => {
  const list = readStations({
    channels: [
      { name: 'São Paulo', group: 'Notícias', id: 0, url: 'hidden' },
      { id: 0, name: 'copy' },
      { id: -1, name: 'bad' },
      { id: 2, name: 'https://tv.example' }
    ]
  });
  expect(list).toHaveLength(1);
  expect(JSON.stringify(list)).not.toContain('hidden');
  expect(filterStations(list, 'sao', 'Notícias')).toEqual(list);
  expect(filterStations(list, 'noticias', '')).toEqual(list);
  expect(filterStations(list, '', 'Cinema')).toEqual([]);
});
test('favorites follow name and group when the order changes', () => {
  const list = readStations({
    channels: [
      { id: 1, name: 'TV', group: 'A' },
      { id: 2, name: 'TV', group: 'B' }
    ]
  });
  const next = readStations({ channels: [{ id: 3, name: 'TV', group: 'B' }] });
  expect(filterStations(next, '', '', new Set([list[1]!.key]))).toEqual(next);
  expect(filterStations(next, '', '', new Set([list[0]!.key]))).toEqual([]);
});
test('rejects failed and unknown playlist responses', () => {
  expect(() => readStations({ channels: [], error: 'offline' })).toThrow();
  expect(() => readStations(null)).toThrow();
});

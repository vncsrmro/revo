import { expect, test } from 'bun:test';
import {
  filterStations,
  providerPlaylist,
  readStations,
  stationCatalog
} from '../iptv';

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

test('categories merge accents and separators but preserve provider keys', () => {
  const stations = readStations({
    channels: [
      { id: 1, name: 'Arena HD', group: 'BR | Esportes' },
      { id: 2, name: 'Arena 2', group: 'br - ESPORTES' },
      { id: 3, name: 'Jornal', group: 'Notícias' },
      { id: 4, name: 'Som' },
      { id: 5, name: 'Outro', group: 'noticias' }
    ]
  });
  const favorites = new Set([stations[1]!.key]);
  const catalog = stationCatalog(stations, '', favorites);
  expect(catalog.categories.map((c) => c.stations.length)).toEqual([2, 2, 1]);
  expect(catalog.stars).toEqual([stations[1]!]);
  expect(catalog.categories.find((c) => c.id === '')?.stations).toEqual([
    stations[3]!
  ]);
  expect(stations[1]!.key).toBe(JSON.stringify(['br - ESPORTES', 'Arena 2']));
  const result = stationCatalog(stations, 'esportes hd arena', favorites);
  expect(result.all).toEqual([stations[0]!]);
  expect(result.stars).toHaveLength(0);
  expect(
    result.categories.find((c) => c.id === 'noticias')?.stations
  ).toHaveLength(0);
});

test('film and series shortcuts keep live sports, radio and adult groups separate', () => {
  const stations = readStations({
    channels: [
      'Filmes Ação',
      'Cine: Jackie Chan',
      'TNT Séries FHD',
      'Brasileirão Série C',
      '24H-MARVEL-FILMES 1',
      '24H-O MASKARA SERIE ANIMADA',
      'Cine',
      'Cinema'
    ].map((name, id) => ({
      id,
      name,
      group: ['', '', '', '', '', '', 'RADIOS', 'ADULTOS'][id]
    }))
  });
  const catalog = stationCatalog(stations, '', new Set());
  expect(catalog.sections.get('movies')?.map((s) => s.id)).toEqual([0, 1, 4]);
  expect(catalog.sections.get('series')?.map((s) => s.id)).toEqual([2, 5]);
  expect(catalog.sections.get('sports')?.map((s) => s.id)).toEqual([3]);
  expect(catalog.sections.get('nonstop')?.map((s) => s.id)).toEqual([4, 5]);
  expect(catalog.all).toHaveLength(8);
});

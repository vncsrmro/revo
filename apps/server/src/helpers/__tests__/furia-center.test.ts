import { expect, test } from 'bun:test';
import { loadFuriaFeed, parseSeries, streamLink } from '../furia-center';
const item = {
  id: 1,
  status: 'running',
  league: { name: 'CS2' },
  serie: { full_name: 'Final' },
  opponents: [
    { opponent: { id: 2, name: 'Rival' } },
    { opponent: { id: 1, name: 'FURIA' } }
  ],
  results: [
    { team_id: 2, score: 0 },
    { team_id: 1, score: 1 }
  ],
  games: [
    { position: 2, status: 'running', map: { name: 'Nuke' }, winner: null },
    {
      position: 1,
      status: 'finished',
      winner: { id: 1 },
      rounds_score: [
        { team_id: 1, score: 13 },
        { team_id: 2, score: 9 }
      ]
    }
  ],
  streams_list: [
    { raw_url: 'https://youtu.be/abcdefghijk', language: 'en' },
    { raw_url: 'https://www.twitch.tv/test_br?ref=ignored', language: 'pt' }
  ]
};
test('aligns scores by team id, orders maps and selects the Portuguese stream', () => {
  const series = parseSeries(item, 1);
  expect(series?.opponent).toBe('Rival');
  expect(series?.score).toBe('1 – 0');
  expect(series?.maps[0]).toMatchObject({ winner: 'FURIA', score: '13 – 9' });
  expect(series?.maps[1]).toMatchObject({ name: 'Nuke', live: true });
  expect(series?.url).toBe('https://www.twitch.tv/test_br');
  expect(parseSeries(item, 9)).toBeNull();
});
test('does not invent missing scores or pass arbitrary URLs to the embed', () => {
  expect(parseSeries({ ...item, results: [] }, 1)?.score).toBeNull();
  expect(streamLink('https://youtu.be/abcdefghijk')).toBe(
    'https://www.youtube.com/watch?v=abcdefghijk'
  );
  for (const input of [
    'javascript:alert(1)',
    'https://twitch.tv.evil.test/a',
    'https://twitch.tv@evil.test/a',
    'http://twitch.tv/example',
    'https://www.youtube.com/watch?v=invalid'
  ])
    expect(streamLink(input)).toBeNull();
});

test('upcoming games, previous results and optional map details stay independent', async () => {
  const request = async (path: string) => {
    if (path.endsWith('/games'))
      return [{ position: 1, status: 'finished', map: { name: 'Inferno' } }];
    if (path.startsWith('upcoming'))
      return [
        { ...item, scheduled_at: new Date(Date.now() + 60000).toISOString() }
      ];
    return [item];
  };
  const full = await loadFuriaFeed('test', 1, true, request);
  expect(full.live?.maps[0]?.name).toBe('Inferno');
  expect(full.live?.maps[0]?.score).toBe('13 – 9');
  expect(full.next.length).toBe(1);
  expect(full.recent?.score).toBe('1 – 0');
  const fallback = await loadFuriaFeed('test', 1, true, async (path) => {
    if (path.endsWith('/games')) throw Error('subscription required');
    return request(path);
  });
  expect(fallback.live?.score).toBe('1 – 0');
});

import { expect, test } from 'bun:test';
import {
  createFuriaSchedule,
  parseFuriaMatch,
  scheduleError
} from '../furia-match';

test('only returns the nearest future FURIA match', async () => {
  const game = (id: number, time: number) =>
    '<tr><td><a href="/team/' +
    id +
    '/team">Team</a><a href="/team/123/mouz">MOUZ</a></td><td><span data-unix="' +
    time +
    '"></span><a href="/matches/42/furia-vs-mouz">Match</a></td></tr>';
  const now = 1900000000000;
  expect(
    await parseFuriaMatch(
      '<table>' +
        game(8297, now - 1) +
        game(33, now + 1) +
        game(8297, now + 9000) +
        game(8297, now + 5000) +
        '</table>',
      now
    )
  ).toEqual({
    start: now + 5000,
    opponent: 'MOUZ',
    path: '/matches/42/furia-vs-mouz'
  });
  expect(
    await parseFuriaMatch('No upcoming matches for FURIA', now)
  ).toBeNull();
  await expect(parseFuriaMatch('blocked', now)).rejects.toThrow();
});

test('shares requests and checks again when the match starts or the source recovers', async () => {
  let now = 1000;
  let calls = 0;
  const game = {
    start: 4000,
    path: '/matches/42/furia-vs-mouz',
    opponent: 'MOUZ'
  };
  const schedule = createFuriaSchedule(
    async () => {
      calls++;
      if (calls === 1) return game;
      if (calls === 2) throw Error('offline');
      return null;
    },
    () => now
  );
  const [first, second] = await Promise.all([schedule(), schedule()]);
  expect(first).toEqual(second);
  expect(first.refreshIn).toBe(3000);
  expect(calls).toBe(1);
  now = 4000;
  expect(await schedule()).toMatchObject({
    match: null,
    available: false,
    refreshIn: 120000
  });
  now += 120000;
  expect(await schedule()).toMatchObject({
    match: null,
    available: true,
    refreshIn: 600000
  });
});

test('distinguishes an empty schedule from a blocked page', async () => {
  expect(
    await parseFuriaMatch('<p>FURIA has <b>no upcoming matches</b></p>', 0)
  ).toBeNull();
  await expect(
    parseFuriaMatch('<title>Just a moment</title>', 0)
  ).rejects.toThrow('HLTV_FORMAT');
  expect(scheduleError(new Error('HLTV_HTTP_403'))).toBe('HLTV_HTTP_403');
  expect(
    scheduleError(
      Object.assign(new Error('DNS failure'), { code: 'ENOTFOUND' })
    )
  ).toBe('ENOTFOUND');
});

test('keeps a future match during a temporary outage and discards it after cancellation', async () => {
  let now = 1000;
  const match = {
    start: 2000000,
    path: '/matches/42/furia-vs-mouz',
    opponent: 'MOUZ'
  };
  const schedule = createFuriaSchedule(
    async () => {
      if (now === 1000) return match;
      if (now === 601000) throw Error('offline');
      return null;
    },
    () => now
  );
  expect((await schedule()).match).toEqual(match);
  now = 601000;
  expect(await schedule()).toMatchObject({ available: false, match });
  now += 120000;
  expect(await schedule()).toMatchObject({ available: true, match: null });
});

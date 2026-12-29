import { z } from 'zod';

const result = z.object({ team_id: z.number(), score: z.number().nullable() });
const game = z.object({
  position: z.number(),
  status: z.string(),
  map: z.object({ name: z.string() }).nullish(),
  winner: z.object({ id: z.number().nullable() }).nullish(),
  rounds_score: z.array(result).nullish()
});
const match = z.object({
  id: z.number(),
  status: z.string(),
  begin_at: z.string().nullish(),
  scheduled_at: z.string().nullish(),
  league: z.object({ name: z.string() }),
  serie: z.object({ full_name: z.string().nullish() }).nullish(),
  tournament: z.object({ name: z.string() }).nullish(),
  opponents: z.array(
    z.object({ opponent: z.object({ id: z.number(), name: z.string() }) })
  ),
  results: z.array(result).nullish(),
  games: z.array(game).nullish(),
  streams_list: z
    .array(
      z.object({
        raw_url: z.string().nullish(),
        language: z.string().nullish(),
        official: z.boolean().nullish()
      })
    )
    .nullish()
});
export const streamLink = (raw: string) => {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password || url.port)
      return null;
    const host = url.hostname.replace(/^www\./, '');
    const id =
      host === 'youtu.be'
        ? url.pathname.slice(1)
        : host === 'youtube.com'
          ? (url.searchParams.get('v') ?? url.pathname.split('/live/')[1])
          : null;
    if (id && /^[a-zA-Z0-9_-]{11}$/.test(id))
      return 'https://www.youtube.com/watch?v=' + id;
    if (host === 'twitch.tv' && /^\/[a-z0-9_]{2,25}\/?$/i.test(url.pathname))
      return 'https://www.twitch.tv' + url.pathname.replace(/\/$/, '');
  } catch {
    return null;
  }
  return null;
};
export const parseSeries = (raw: unknown, id: number) => {
  const data = match.safeParse(raw).data;
  if (!data || !data.opponents.some((o) => o.opponent.id === id)) return null;
  const rival = data.opponents.find((o) => o.opponent.id !== id)?.opponent;
  const score = (list: z.infer<typeof result>[] | null | undefined) => {
    const a = list?.find((r) => r.team_id === id)?.score;
    const b = list?.find((r) => r.team_id === rival?.id)?.score;
    return a != null && b != null ? a + ' – ' + b : null;
  };
  const streams = (data.streams_list ?? [])
    .map((s) => ({
      priority: (s.language === 'pt' ? 2 : 0) + (s.official ? 1 : 0),
      url: streamLink(s.raw_url ?? '')
    }))
    .filter((s) => s.url)
    .sort((a, b) => b.priority - a.priority);
  return {
    id: data.id,

    opponent: rival?.name ?? 'TBD',
    event: [data.league.name, data.serie?.full_name || data.tournament?.name]
      .filter(Boolean)
      .join(' · '),
    start: Date.parse(data.begin_at || data.scheduled_at || '') || 0,
    score: score(data.results),
    url: streams[0]?.url ?? null,
    maps: (data.games ?? [])
      .filter((g) => g.status !== 'not_played')
      .sort((a, b) => a.position - b.position)
      .map((g) => ({
        position: g.position,
        name: g.map?.name,
        score: score(g.rounds_score),
        winner:
          g.winner?.id === id
            ? 'FURIA'
            : g.winner?.id === rival?.id
              ? rival?.name
              : null,
        live: g.status === 'running'
      }))
  };
};
type TSeries = NonNullable<ReturnType<typeof parseSeries>>;
const api = async (path: string, token: string) => {
  const response = await fetch(
    'https://api.pandascore.co/csgo/matches/' + path,
    {
      headers: { Authorization: 'Bearer ' + token },
      redirect: 'error',
      signal: AbortSignal.timeout(6500)
    }
  );
  if (!response.ok) throw Error('PandaScore HTTP ' + response.status);
  return z.array(z.unknown()).parse(await response.json());
};
export const loadFuriaFeed = async (
  token: string,
  id: number,
  withDetails: boolean,
  request = api
) => {
  const list = async (kind: string, count: number) => {
    const data = await request(
      kind +
        '?filter[opponent_id]=' +
        id +
        '&per_page=' +
        count +
        '&sort=' +
        (kind === 'past' ? '-' : '') +
        'begin_at',
      token
    );
    return data
      .map((value) => ({ series: parseSeries(value, id), raw: value }))
      .filter(
        (entry): entry is { series: TSeries; raw: unknown } =>
          entry.series !== null
      );
  };
  const [running, next, past] = await Promise.all([
    list('running', 2),
    list('upcoming', 30),
    list('past', 1)
  ]);
  const current = running[0] ?? past[0];
  if (current && withDetails) {
    try {
      const games = await request(current.series.id + '/games', token);
      const raw = match.parse(current.raw);
      const extra = z.array(game).parse(games);
      const merged = new Map((raw.games ?? []).map((g) => [g.position, g]));
      for (const detail of extra) {
        const previous = merged.get(detail.position);
        merged.set(detail.position, {
          ...detail,
          map: detail.map ?? previous?.map,
          winner: detail.winner ?? previous?.winner,
          rounds_score: detail.rounds_score ?? previous?.rounds_score
        });
      }
      current.series =
        parseSeries({ ...raw, games: [...merged.values()] }, id) ??
        current.series;
    } catch {
      // Match summaries remain usable without a detailed map subscription.
    }
  }
  return {
    live: running[0]?.series ?? null,
    recent: past[0]?.series ?? null,
    next: next.map((m) => m.series).filter((m) => m.start > Date.now())
  };
};
type TFeed = Awaited<ReturnType<typeof loadFuriaFeed>>;
let cache: Promise<TFeed | null> | undefined;
let expires = 0;
export const furiaCenter = async () => {
  const token = process.env.REVO_PANDASCORE_TOKEN?.trim();
  const id = Number(process.env.REVO_PANDASCORE_TEAM);
  if (!token || !Number.isSafeInteger(id) || id <= 0)
    return { status: 'disabled', feed: null };
  if (!cache || Date.now() >= expires) {
    expires = Date.now() + 30000;
    cache = loadFuriaFeed(token, id, process.env.REVO_PANDASCORE_MAPS === '1')
      .then((feed) => {
        expires = Date.now() + (feed.live ? 30000 : 60000);
        return feed;
      })
      .catch(() => {
        expires = Date.now() + 120000;
        return null;
      });
  }
  const feed = await cache;
  return { status: feed ? 'ready' : 'offline', feed };
};

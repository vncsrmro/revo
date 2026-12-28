export const isIptv = (id: string) => id === 'iptv' || id === 'sharkord-iptv';

export const providerPlaylist = (
  host: string,
  username: string,
  password: string
) => {
  const base = host.trim();
  if (!base || !username.trim() || !password || /[?#@\\\s]/.test(base))
    return null;
  try {
    const url = new URL(base.includes('://') ? base : 'https://' + base);
    if (
      url.protocol !== 'https:' ||
      url.pathname !== '/' ||
      url.username ||
      url.password
    )
      return null;
    url.pathname = '/get.php';
    url.searchParams.set('username', username.trim());
    url.searchParams.set('password', password);
    url.searchParams.set('type', 'm3u_plus');
    url.searchParams.set('output', 'm3u8');
    return url.href;
  } catch {
    return null;
  }
};

const normalize = (s: string) => {
  const decomposed = s.normalize('NFD');
  const plain = decomposed.replace(/[\u0300-\u036f]/g, '');
  const lower = plain.toLowerCase();
  const spaced = lower.replace(/[|•·_\-:/\s]+/g, ' ');
  return spaced.trim();
};

export type TStation = {
  id: number;
  name: string;
  group: string;
  key: string;
  search: string;
  groupId: string;
  topics: TTopic[];
};

export const readStations = (result: unknown): TStation[] => {
  if (
    !result ||
    typeof result !== 'object' ||
    !('channels' in result) ||
    !Array.isArray(result.channels) ||
    ('error' in result && result.error)
  )
    throw new Error('IPTV unavailable');
  const stations: TStation[] = [];
  const ids = new Set<number>();
  for (const item of result.channels) {
    if (
      !item ||
      !Number.isSafeInteger(item.id) ||
      item.id < 0 ||
      ids.has(item.id) ||
      typeof item.name !== 'string'
    )
      continue;
    const name = item.name.trim();
    const group = typeof item.group === 'string' ? item.group.trim() : '';
    if (!name || /:\/\//.test(name + group)) continue;
    ids.add(item.id);
    const groupId = normalize(group);
    const search = normalize(name + ' ' + group);
    stations.push({
      id: item.id,
      name,
      group,
      key: JSON.stringify([group, name]),
      search,
      groupId,
      topics: stationTopics(search, groupId)
    });
  }
  return stations;
};

export const filterStations = (
  stations: TStation[],
  query: string,
  group: string,
  favorites?: Set<string>
) => {
  const term = normalize(query);
  const words = term.split(' ');
  const category = normalize(group);
  return stations.filter(
    (s) =>
      (!group || s.groupId === category) &&
      (!favorites || favorites.has(s.key)) &&
      words.every((word) => s.search.includes(word))
  );
};

const topics = [
  [
    'sports',
    /\b(esportes?|sports?|espn\d*|sportv\d*|premiere|brasileirao|futebol|ufc|combate|campeonato|libertadores|champions league|formula 1|nba|serie [abcd] jogo)\b/
  ],
  [
    'movies',
    /\b(filmes?|movies?|cinema|cine|cinecanal|cinemax|telecine|megapix|space|hbo|paramount channel|studio universal|canal hollywood)\b/
  ],
  [
    'series',
    /\b(series?|seriados?|novelas?|tnt series|warner channel|axn|universal tv|sony channel|sitcom|friends|chaves|the walking dead|breaking bad|game of thrones|os simpsons|supernatural|the big bang theory|two and a half men|greys anatomy|s\d{1,2}e\d{1,3})\b/
  ],
  [
    'kids',
    /\b(infantil|infantis|kids|desenhos?|cartoon|nickelodeon|disney jr|disney junior|boomerang|gloob|baby tv|discovery k|tooncast)\b/
  ],
  [
    'news',
    /\b(noticias|jornalismo|news|cnn|globonews|bandnews|bbc|recordnews|jovem pan)\b/
  ],
  ['music', /\b(musica|music|musicais|mtv|multishow|bis|vh1)\b/],
  ['nonstop', /\b24 ?h(?:oras)?\b/]
] as const;

export type TTopic = (typeof topics)[number][0];
export type TStationView =
  | { type: 'all' }
  | { type: 'stars' }
  | { type: 'topic'; id: TTopic }
  | { type: 'category'; id: string };

const stationTopics = (search: string, groupId: string) => {
  const matches: TTopic[] = [];
  if (/\b(adultos?|adult|radios?)\b/.test(groupId)) return matches;
  for (const [topic, pattern] of topics) {
    if (topic === 'series' && matches.includes('sports')) continue;
    if (pattern.test(search)) matches.push(topic);
  }
  return matches;
};

export const stationCatalog = (
  stations: TStation[],
  query: string,
  favorites: Set<string>
) => {
  const groups = new Map<
    string,
    { id: string; name: string; stations: TStation[] }
  >();
  const all = filterStations(stations, query, '');
  const stars: TStation[] = [];
  const sections = new Map<TTopic, TStation[]>();
  const results = new Set(all);
  for (const station of stations) {
    const id = station.groupId;
    if (!groups.has(id))
      groups.set(id, { id, name: station.group, stations: [] });
    const matched = results.has(station);
    if (matched) {
      const group = groups.get(id);
      group?.stations.push(station);
      if (favorites.has(station.key)) stars.push(station);
    }
    for (const topic of station.topics) {
      if (!sections.has(topic)) sections.set(topic, []);
      const list = sections.get(topic);
      if (matched) list?.push(station);
    }
  }
  const categories = Array.from(groups.values());
  categories.sort((a, b) => {
    if (a.id === b.id) return 0;
    if (!a.id) return 1;
    if (!b.id) return -1;
    return a.name.localeCompare(b.name, undefined, {
      numeric: true,
      sensitivity: 'base'
    });
  });
  return { all, stars, categories, sections };
};

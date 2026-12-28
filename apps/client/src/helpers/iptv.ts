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
  return plain.toLowerCase();
};

export type TStation = {
  id: number;
  name: string;
  group: string;
  key: string;
  search: string;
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
    stations.push({
      id: item.id,
      name,
      group,
      key: JSON.stringify([group, name]),
      search: normalize(name + ' ' + group)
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
  const term = normalize(query.trim());
  return stations.filter(
    (s) =>
      (!group || s.group === group) &&
      (!favorites || favorites.has(s.key)) &&
      s.search.includes(term)
  );
};

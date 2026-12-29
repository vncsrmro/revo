type TMatch = { start: number; opponent: string; path: string };
export const parseFuriaMatch = async (html: string, now: number) => {
  const matches: TMatch[] = [];
  let row: TMatch | undefined;
  let team = false;

  const parser = new HTMLRewriter()
    .on('tr, .upcomingMatch, .match-wrapper', {
      element(el) {
        if (row) return;
        const item = { start: 0, opponent: '', path: '' };
        row = item;
        team = [
          el.getAttribute('team1'),
          el.getAttribute('team2'),
          el.getAttribute('data-team1'),
          el.getAttribute('data-team2')
        ].includes('8297');
        el.onEndTag(() => {
          if (team && item.path && item.start > now) matches.push(item);
          row = undefined;
        });
      }
    })
    .on('a[href]', {
      element(el) {
        const url = el.getAttribute('href') ?? '';
        if (!row) return;
        if (/^\/matches\/\d+\/[a-z0-9-]+$/i.test(url)) row.path = url;
        if (url.startsWith('/team/8297/')) team = true;
        else if (/^\/team\/\d+\//.test(url))
          row.opponent = (url.split('/')[3] ?? '')
            .replaceAll('-', ' ')
            .toUpperCase()
            .slice(0, 32);
      }
    })
    .on('img[alt]', {
      element(el) {
        if (!row) return;
        const alt = el.getAttribute('alt')?.trim();
        if (alt?.toUpperCase() === 'FURIA') team = true;
        else if (alt && (el.getAttribute('src') ?? '').includes('teamlogo'))
          row.opponent = alt.slice(0, 32);
      }
    })
    .on('[data-unix], [data-time]', {
      element(el) {
        if (!row) return;
        const time = Number(
          el.getAttribute('data-unix') ?? el.getAttribute('data-time')
        );
        if (time > 1e12 && time < 1e13) row.start = time;
      }
    });
  await parser.transform(new Response(html)).text();
  if (
    !matches.length &&
    !/No upcoming matches for FURIA|FURIA has no upcoming matches/i.test(
      html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
    )
  )
    throw Error('HLTV_FORMAT');
  return matches.sort((a, b) => a.start - b.start)[0] ?? null;
};

export const fetchFuriaMatch = async () => {
  const response = await fetch('https://www.hltv.org/team/8297/furia', {
    signal: AbortSignal.timeout(7000),
    redirect: 'manual'
  });
  if (!response.ok) throw Error('HLTV_HTTP_' + response.status);
  return parseFuriaMatch(await response.text(), Date.now());
};

export const scheduleError = (error: unknown) => {
  if (!(error instanceof Error)) return 'HLTV_UNAVAILABLE';
  if (error.name === 'TimeoutError' || error.name === 'AbortError')
    return 'HLTV_TIMEOUT';
  if (/^HLTV_(HTTP_\d{3}|FORMAT)$/.test(error.message)) return error.message;
  const code = 'code' in error ? String(error.code) : '';
  return /^[A-Z_0-9]{2,40}$/.test(code) ? code : 'HLTV_UNAVAILABLE';
};

export const createFuriaSchedule = (
  load: () => Promise<TMatch | null>,
  clock = Date.now
) => {
  let pending: Promise<void> | undefined;
  let match: TMatch | null = null;
  let available = false;
  let expiry = 0;
  const update = async () => {
    try {
      match = await load();
      available = true;
      expiry = Math.min(clock() + 10 * 60000, match?.start ?? Infinity);
    } catch {
      available = false;
      expiry = clock() + 2 * 60000;
    }
  };
  return async () => {
    if (clock() >= expiry) {
      pending ??= update().finally(() => {
        pending = undefined;
      });
      await pending;
    }
    const now = clock();
    if (match && match.start <= now) match = null;
    return { match, available, now, refreshIn: Math.max(1000, expiry - now) };
  };
};

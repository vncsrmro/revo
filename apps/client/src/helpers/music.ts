export const parseMusicLink = (text: string) => {
  try {
    const raw = text.trim();
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw);
    if (url.username || url.password || url.port) return null;
    const host = url.hostname.replace(/^(www|m|music)\./, '');
    const parts = url.pathname.split('/').filter(Boolean);
    if (
      host === 'soundcloud.com' &&
      parts.length === 2 &&
      parts.every((part) => /^[a-z0-9_-]+$/i.test(part))
    ) {
      return 'sc:' + parts.join('/');
    }
    let id: string | null | undefined;
    if (host === 'youtu.be') id = parts[0];
    if (host === 'youtube.com') {
      if (parts[0] === 'watch') id = url.searchParams.get('v');
      else if (['shorts', 'embed', 'live'].includes(parts[0] ?? ''))
        id = parts[1];
    }
    return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
};

export const externalSearch = (term: string) => {
  const q = encodeURIComponent(term.trim());
  return [
    ['YouTube', 'https://www.youtube.com/results?search_query=' + q],
    ['SoundCloud', 'https://soundcloud.com/search/sounds?q=' + q],
    ['Deezer', 'https://www.deezer.com/search/' + q],
    ['Apple Music', 'https://music.apple.com/br/search?term=' + q],
    ['Spotify', 'https://open.spotify.com/search/' + q]
  ] as const;
};

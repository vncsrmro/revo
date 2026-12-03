import type { TJoinedMessage } from '@sharkord/shared';

export type TWatchPartyProvider = 'youtube' | 'twitch' | 'kick';

export type TWatchPartyMedia = {
  provider: TWatchPartyProvider;
  embedUrl: string;
  originalUrl: string;
  label: string;
};

export type TWatchPartySession = TWatchPartyMedia & {
  messageId: number;
  userId: number | null;
  createdAt: number;
};

const stripHtmlToText = (html: string): string => {
  return html
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/p>\s*<p[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
};

const extractFirstHref = (html: string): string | undefined => {
  const match = html.match(/href=["']([^"']+)["']/i);
  return match?.[1]?.replace(/&amp;/g, '&');
};

const parseYoutubeTimestamp = (raw: string | null): number | undefined => {
  if (!raw) return undefined;

  if (/^\d+$/.test(raw)) {
    const secs = Number(raw);
    return secs > 0 ? secs : undefined;
  }

  const match = raw.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i);
  if (!match) return undefined;

  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2] ?? 0);
  const seconds = Number(match[3] ?? 0);
  const total = hours * 3600 + minutes * 60 + seconds;

  return total > 0 ? total : undefined;
};

const getTwitchParentHost = (): string => {
  if (typeof window !== 'undefined' && window.location.hostname) {
    return window.location.hostname;
  }
  return 'localhost';
};

const parseYoutubeMedia = (url: URL): TWatchPartyMedia | undefined => {
  const hostname = url.hostname.replace(/^(www\.|m\.|music\.)/, '');
  let videoId: string | undefined;

  if (hostname === 'youtu.be') {
    videoId = url.pathname.split('/').filter(Boolean)[0];
  } else if (hostname === 'youtube.com' || hostname.endsWith('.youtube.com')) {
    const segments = url.pathname.split('/').filter(Boolean);
    if (url.pathname === '/watch') {
      videoId = url.searchParams.get('v') ?? undefined;
    } else if (
      segments[0] &&
      ['shorts', 'embed', 'v', 'live'].includes(segments[0])
    ) {
      videoId = segments[1];
    }
  }

  if (!videoId || !/^[a-zA-Z0-9_-]{6,}$/.test(videoId)) {
    return undefined;
  }

  const startSeconds =
    parseYoutubeTimestamp(url.searchParams.get('t')) ??
    parseYoutubeTimestamp(url.searchParams.get('start'));

  const params = new URLSearchParams({
    autoplay: '1',
    rel: '0'
  });

  if (startSeconds) {
    params.set('start', String(startSeconds));
  }

  return {
    provider: 'youtube',
    embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?${params.toString()}`,
    originalUrl: url.toString(),
    label: `YouTube (${videoId})`
  };
};

const parseTwitchMedia = (url: URL): TWatchPartyMedia | undefined => {
  const hostname = url.hostname.replace(/^(www\.|m\.)/, '');
  const parent = encodeURIComponent(getTwitchParentHost());
  const segments = url.pathname.split('/').filter(Boolean);

  if (hostname === 'clips.twitch.tv') {
    const clipSlug = segments[0];
    if (!clipSlug) return undefined;

    return {
      provider: 'twitch',
      embedUrl: `https://clips.twitch.tv/embed?clip=${encodeURIComponent(clipSlug)}&parent=${parent}&autoplay=true`,
      originalUrl: url.toString(),
      label: `Twitch Clip (${clipSlug})`
    };
  }

  if (hostname !== 'twitch.tv') {
    return undefined;
  }

  if (segments[0] === 'videos' && segments[1]) {
    const videoId = segments[1];
    return {
      provider: 'twitch',
      embedUrl: `https://player.twitch.tv/?video=${encodeURIComponent(videoId)}&parent=${parent}&autoplay=true`,
      originalUrl: url.toString(),
      label: `Twitch VOD (${videoId})`
    };
  }

  if (segments[1] === 'clip' && segments[2]) {
    const clipSlug = segments[2];
    return {
      provider: 'twitch',
      embedUrl: `https://clips.twitch.tv/embed?clip=${encodeURIComponent(clipSlug)}&parent=${parent}&autoplay=true`,
      originalUrl: url.toString(),
      label: `Twitch Clip (${clipSlug})`
    };
  }

  const channel = segments[0];
  if (
    !channel ||
    [
      'directory',
      'downloads',
      'jobs',
      'p',
      'settings',
      'subscriptions',
      'turbo',
      'wallet'
    ].includes(channel.toLowerCase())
  ) {
    return undefined;
  }

  return {
    provider: 'twitch',
    embedUrl: `https://player.twitch.tv/?channel=${encodeURIComponent(channel)}&parent=${parent}&autoplay=true`,
    originalUrl: url.toString(),
    label: `Twitch (${channel})`
  };
};

const parseKickMedia = (url: URL): TWatchPartyMedia | undefined => {
  const hostname = url.hostname.replace(/^(www\.|m\.)/, '');
  if (hostname !== 'kick.com') {
    return undefined;
  }

  const segments = url.pathname.split('/').filter(Boolean);
  if (segments.length === 0) {
    return undefined;
  }

  if (segments[0] === 'video' && segments[1]) {
    const videoId = segments[1];
    return {
      provider: 'kick',
      embedUrl: `https://player.kick.com/video/${encodeURIComponent(videoId)}`,
      originalUrl: url.toString(),
      label: `Kick VOD (${videoId})`
    };
  }

  if (segments[1] === 'videos' && segments[2]) {
    const videoId = segments[2];
    return {
      provider: 'kick',
      embedUrl: `https://player.kick.com/video/${encodeURIComponent(videoId)}`,
      originalUrl: url.toString(),
      label: `Kick VOD (${videoId})`
    };
  }

  const channel = segments[0];
  if (
    !channel ||
    ['browse', 'categories', 'following', 'search', 'settings'].includes(
      channel.toLowerCase()
    )
  ) {
    return undefined;
  }

  return {
    provider: 'kick',
    embedUrl: `https://player.kick.com/${encodeURIComponent(channel)}`,
    originalUrl: url.toString(),
    label: `Kick (${channel})`
  };
};

export const parseWatchPartyUrl = (
  rawUrl: string
): TWatchPartyMedia | undefined => {
  const normalized = /^https?:\/\//i.test(rawUrl)
    ? rawUrl
    : `https://${rawUrl}`;

  let url: URL;
  try {
    url = new URL(normalized);
  } catch {
    return undefined;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return undefined;
  }

  return parseYoutubeMedia(url) ?? parseTwitchMedia(url) ?? parseKickMedia(url);
};

export type TWatchPartyCommand =
  { type: 'play'; media: TWatchPartyMedia } | { type: 'stop' };

export const parseWatchPartyCommand = (
  content: string | null | undefined
): TWatchPartyCommand | undefined => {
  if (!content) return undefined;

  const plainText = stripHtmlToText(content);
  if (!plainText) return undefined;

  if (/^!stop(?:\s|$)/i.test(plainText)) {
    return { type: 'stop' };
  }

  const playMatch = plainText.match(/^!play\s+(\S+)/i);
  if (!playMatch) {
    return undefined;
  }

  const candidateUrl = extractFirstHref(content) ?? playMatch[1];
  if (!candidateUrl) {
    return undefined;
  }

  const media = parseWatchPartyUrl(candidateUrl);
  if (!media) {
    return undefined;
  }

  return { type: 'play', media };
};

export const getActiveWatchPartySession = (
  messages: TJoinedMessage[]
): TWatchPartySession | undefined => {
  // Scan from newest to oldest so we find the most recent !play or !stop immediately
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i];
    if (!message) continue;

    const command = parseWatchPartyCommand(message.content);
    if (!command) continue;

    if (command.type === 'stop') {
      return undefined;
    }

    return {
      ...command.media,
      messageId: message.id,
      userId: message.userId,
      createdAt: message.createdAt
    };
  }

  return undefined;
};

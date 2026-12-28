import { z } from 'zod';
import { durationSeconds, type TMusicVideo } from './music-queue';

export const videoId = z.string().regex(/^[A-Za-z0-9_-]{11}$/);
const soundPath = z
  .string()
  .max(220)
  .regex(/^sc:[a-z0-9_-]+\/[a-z0-9_-]+$/i);
export const musicId = z.union([videoId, soundPath]);
const title = z.string().min(1).max(400);
const snippet = z.object({ title, channelTitle: title });
export const musicSearchEnabled = () =>
  Boolean(process.env.REVO_YOUTUBE_API_KEY?.trim());

const api = async (
  path: 'search' | 'videos',
  params: Record<string, string>
) => {
  const url = new URL('https://www.googleapis.com/youtube/v3/' + path);
  url.search = new URLSearchParams(params).toString();
  const response = await fetch(url, {
    headers: {
      'X-Goog-Api-Key': process.env.REVO_YOUTUBE_API_KEY?.trim() ?? ''
    },
    redirect: 'error',
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) return null;
  return response.json();
};

export const searchMusic = async (q: string) => {
  const result = await api('search', {
    part: 'snippet',
    q,
    type: 'video',
    videoEmbeddable: 'true',
    videoSyndicated: 'true',
    maxResults: '10',
    safeSearch: 'moderate'
  });
  const schema = z.object({
    items: z.array(z.object({ id: z.object({ videoId }), snippet }))
  });
  const parsed = schema.safeParse(result);
  if (!parsed.success) return null;
  return parsed.data.items.map(({ id, snippet }) => ({
    id: id.videoId,
    title: snippet.title,
    author: snippet.channelTitle
  }));
};

export const musicMetadata = async (
  id: string
): Promise<TMusicVideo | null> => {
  if (id.startsWith('sc:')) {
    const url = new URL('https://soundcloud.com/oembed');
    url.searchParams.set('url', 'https://soundcloud.com/' + id.slice(3));
    url.searchParams.set('format', 'json');
    const response = await fetch(url, {
      signal: AbortSignal.timeout(8000),
      redirect: 'error'
    });
    if (!response.ok) return null;
    const result = await response.json();
    const parsed = z
      .object({ title, author_name: title.optional(), html: z.string() })
      .safeParse(result);
    if (!parsed.success || !/tracks(?:%2F|\/)\d+/i.test(parsed.data.html))
      return null;
    return {
      id,
      title: parsed.data.title,
      author: parsed.data.author_name ?? 'SoundCloud',
      seconds: null
    };
  }
  if (musicSearchEnabled()) {
    const result = await api('videos', {
      part: 'snippet,contentDetails,status',
      id
    });
    const item = z.object({
      snippet,
      contentDetails: z.object({ duration: z.string() }),
      status: z.object({ embeddable: z.boolean() })
    });
    const parsed = z.object({ items: z.array(item) }).safeParse(result);
    const video = parsed.data?.items[0];
    if (!video?.status.embeddable) return null;
    return {
      id,
      title: video.snippet.title,
      author: video.snippet.channelTitle,
      seconds: durationSeconds(video.contentDetails.duration)
    };
  }
  const url = new URL('https://www.youtube.com/oembed');
  url.searchParams.set('url', 'https://www.youtube.com/watch?v=' + id);
  url.searchParams.set('format', 'json');
  const response = await fetch(url, {
    signal: AbortSignal.timeout(8000),
    redirect: 'error'
  });
  if (!response.ok) return null;
  const result = await response.json();
  const parsed = z.object({ title, author_name: title }).safeParse(result);
  if (!parsed.success) return null;
  return {
    id,
    title: parsed.data.title,
    author: parsed.data.author_name,
    seconds: null
  };
};

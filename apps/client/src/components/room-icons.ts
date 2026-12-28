import { useServerId } from '@/features/server/hooks';
import { useOwnUserId } from '@/features/server/users/hooks';
import { useSyncExternalStore } from 'react';

const badges = new Map([
  ['GERALZ\u00c3O', 'stadium.webp'],
  ['GERALZAO', 'stadium.webp'],
  ['CS2', 'cs2.ico'],
  ['GTA IV', 'gta-neon.ico'],
  ['ROBRUN', 'rob-run.ico'],
  ['ROB RUN', 'rob-run.ico'],
  ['VOIP DOS CRIA', 'cria.webp'],
  ['VOIP DOS CRIAS', 'cria.webp']
]);

export const examples = [
  ['stadium.webp', 'roomIconStadium'],
  ['cria.webp', 'roomIconCria'],
  ['cs2.ico', 'CS2'],
  ['gta-neon.ico', 'GTA'],
  ['rob-run.ico', 'ROBRUN'],
  ['gaming', 'roomIconGaming'],
  ['music', 'roomIconMusic'],
  ['movies', 'roomIconMovies'],
  ['coffee', 'roomIconCoffee'],
  ['trophy', 'roomIconTrophy']
] as const;

const eventName = 'revo:room-icon-changed';

const subscribe = (notify: () => void) => {
  window.addEventListener(eventName, notify);
  window.addEventListener('storage', notify);
  return () => {
    window.removeEventListener(eventName, notify);
    window.removeEventListener('storage', notify);
  };
};

export const defaultRoomIcon = (name: string) =>
  badges.get(name.trim().toUpperCase());

export const readIcon = (key: string) => {
  try {
    const value = localStorage.getItem(key);
    if (
      value &&
      (examples.some(([id]) => id === value) ||
        /^data:image\/(webp|png);base64,/.test(value))
    )
      return value;
  } catch {
    return null;
  }
  return null;
};

export const useRoomIcon = (channelId: number) => {
  const server = useServerId();
  const user = useOwnUserId();
  const key = JSON.stringify(['revo-room-icon', server, user, channelId]);
  const value = useSyncExternalStore(subscribe, () => readIcon(key));
  const save = (next: string | null) => {
    if (next === null) localStorage.removeItem(key);
    else localStorage.setItem(key, next);
    window.dispatchEvent(new Event(eventName));
  };
  return { key, value, save };
};

export const loadRoomImage = async (file: File) => {
  if (
    ![
      'image/png',
      'image/jpeg',
      'image/webp',
      'image/x-icon',
      'image/vnd.microsoft.icon'
    ].includes(file.type) ||
    file.size > 5 * 1024 * 1024
  )
    throw new Error('Invalid icon');
  const image = new Image();
  const url = URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode();
    const edge = Math.max(image.naturalWidth, image.naturalHeight);
    if (!edge || edge > 8192) throw new Error('Invalid dimensions');
    const canvas = document.createElement('canvas');
    const scale = Math.min(256 / edge, 1);
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Missing canvas');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/webp', 0.96);
  } finally {
    URL.revokeObjectURL(url);
  }
};

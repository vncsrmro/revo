import type { ReactNode } from 'react';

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

const VoiceRoomIcon = ({
  name,
  children
}: {
  name?: string;
  children: ReactNode;
}) => {
  const key = name?.trim().toUpperCase() ?? '';
  const badge = badges.get(key);
  if (!badge) return children;

  return (
    <img
      src={'/room-icons/' + badge}
      alt=""
      draggable={false}
      width={24}
      height={24}
      className="size-6 shrink-0 rounded-md object-contain"
    />
  );
};

export { VoiceRoomIcon };

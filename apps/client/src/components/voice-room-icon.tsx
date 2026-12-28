import { Coffee, Film, Gamepad2, Music2, Trophy } from 'lucide-react';
import type { ReactNode } from 'react';
import { defaultRoomIcon, useRoomIcon } from './room-icons';

const symbols = new Map([
  ['gaming', { Icon: Gamepad2, color: 'bg-violet-600' }],
  ['music', { Icon: Music2, color: 'bg-pink-600' }],
  ['movies', { Icon: Film, color: 'bg-sky-600' }],
  ['coffee', { Icon: Coffee, color: 'bg-amber-700' }],
  ['trophy', { Icon: Trophy, color: 'bg-emerald-600' }]
]);

export const RoomBadge = ({
  value,
  size = 24
}: {
  value: string;
  size?: number;
}) => {
  const symbol = symbols.get(value);
  const style = { width: size, height: size, borderRadius: size / 4 };
  if (symbol) {
    const { Icon, color } = symbol;
    return (
      <span
        aria-hidden="true"
        style={style}
        className={
          'inline-grid shrink-0 place-items-center text-white ' + color
        }
      >
        <Icon size={Math.round(size * 0.68)} />
      </span>
    );
  }
  return (
    <img
      alt=""
      draggable={false}
      style={style}
      className="shrink-0 object-contain"
      src={value.startsWith('data:') ? value : '/room-icons/' + value}
    />
  );
};

export const VoiceRoomIcon = ({
  channelId,
  name,
  children
}: {
  channelId: number;
  name?: string;
  children: ReactNode;
}) => {
  const { value } = useRoomIcon(channelId);
  const badge = value ?? defaultRoomIcon(name ?? '');
  return badge ? <RoomBadge value={badge} /> : children;
};

import { gameCatalog } from '@sharkord/shared';
import { Gamepad2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

export const GameStatus = ({
  game
}: {
  game: { name: string; since: number };
}) => {
  const { t } = useTranslation('sidebar');
  const [now, setNow] = useState(Date.now);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  const minutes = Math.max(0, Math.floor((now - game.since) / 60000));
  const elapsed =
    minutes >= 60
      ? Math.floor(minutes / 60) + 'h ' + (minutes % 60) + 'm'
      : minutes === 0
        ? '<1m'
        : minutes + 'm';
  const id = gameCatalog.find((g) => g.name === game.name)?.steam;
  const label = (
    <>
      {id && !failed ? (
        <img
          className="h-4 w-6 rounded object-cover"
          src={
            'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/' +
            id +
            '/capsule_184x69.jpg'
          }
          referrerPolicy="no-referrer"
          alt=""
          onError={() => setFailed(true)}
        />
      ) : (
        <Gamepad2 size={14} />
      )}
      <span className="truncate">{game.name}</span>
      <span className="shrink-0 tabular-nums">{elapsed}</span>
    </>
  );
  const style = 'flex items-center gap-1 text-[10px] text-emerald-400';
  return id ? (
    <a
      className={style}
      title={t('steamLink', { game: game.name })}
      href={'https://store.steampowered.com/app/' + id + '/'}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
    >
      {label}
    </a>
  ) : (
    <span className={style}>{label}</span>
  );
};

import { getTRPCClient, type TRouterOutputs } from '@/lib/trpc';
import { ArrowUpRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FuriaCenter } from './center';
import './furia-match.css';

type TSchedule = TRouterOutputs['others']['furiaMatch'];
export const FuriaMatch = () => {
  const { t, i18n } = useTranslation('sidebar');
  const [schedule, setSchedule] = useState<TSchedule>();
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    let active = true;
    let pending = false;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      if (!active || pending) return;
      pending = true;
      clearTimeout(timer);
      let delay = 120000;
      try {
        const data = await getTRPCClient().others.furiaMatch.query();
        if (!active) return;
        const local = Date.now();
        setNow(local);
        setOffset(data.now - local);
        setSchedule(data);
        delay = data.refreshIn ?? 600000;
      } catch {
        if (active)
          setSchedule((previous) =>
            previous
              ? { ...previous, available: false }
              : {
                  available: false,
                  match: null,
                  now: Date.now(),
                  refreshIn: delay
                }
          );
      } finally {
        pending = false;
        if (active) timer = setTimeout(refresh, delay);
      }
    };
    const resume = () => {
      if (!document.hidden) {
        setNow(Date.now());
        refresh();
      }
    };
    refresh();
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('focus', resume);
    window.addEventListener('online', resume);
    return () => {
      active = false;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('focus', resume);
      window.removeEventListener('online', resume);
    };
  }, []);
  const [backup, setBackup] = useState<
    { start: number; opponent: string } | undefined
  >();
  const useBackup = !!backup && !schedule?.available;
  const fixture = useBackup ? backup : schedule?.match;
  const start = fixture?.start;
  useEffect(() => {
    if (!start) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [start]);
  const seconds = Math.ceil(((start ?? 0) - now - offset) / 1000);
  const match = seconds > 0 ? fixture : null;
  const values = [
    Math.floor(seconds / 86400),
    Math.floor(seconds / 3600) % 24,
    Math.floor(seconds / 60) % 60,
    seconds % 60
  ];
  const units = t('furiaUnits').split(',');
  return (
    <>
      <a
        className="furia-next"
        title={schedule?.available === false ? t('furiaCheck') : undefined}
        target="_blank"
        rel="noopener noreferrer"
        href={
          'https://www.hltv.org' +
          ((!useBackup && match && schedule?.match?.path) || '/team/8297/furia')
        }
      >
        <div className="furia-next-head">
          <img src="/furia/furia-mark.webp" alt="FURIA" />
          <div>
            <small>{t('furiaNext')} · CS2</small>
            <strong>
              {match
                ? 'FURIA' + (match.opponent ? ' × ' + match.opponent : '')
                : schedule?.available === false
                  ? t('furiaCheck')
                  : t('furiaPending')}
            </strong>
          </div>
          <ArrowUpRight size={14} />
        </div>
        {match && (
          <>
            <div role="timer" className="furia-clock">
              {values.map((value, index) => (
                <div key={units[index]}>
                  {String(value).padStart(2, '0')}
                  <small>{units[index]}</small>
                </div>
              ))}
            </div>
            <div className="furia-next-date">
              <time dateTime={new Date(match.start).toISOString()}>
                {new Intl.DateTimeFormat(i18n.language, {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit'
                }).format(match.start)}
              </time>
              <span>
                {useBackup
                  ? 'PandaScore'
                  : schedule?.available
                    ? 'HLTV'
                    : t('furiaStale')}
              </span>
            </div>
          </>
        )}
      </a>
      <FuriaCenter
        onUpcoming={setBackup}
        start={match?.start}
        opponent={match?.opponent}
        offset={offset}
      />
    </>
  );
};

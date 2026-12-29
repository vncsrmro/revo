import { useCurrentVoiceChannelId } from '@/features/server/channels/hooks';
import { getTRPCClient, type TRouterOutputs } from '@/lib/trpc';
import { Button, Dialog, DialogContent, DialogTitle } from '@sharkord/ui';
import { Bell, BellOff, ChevronRight, Radio } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

type TCenter = TRouterOutputs['voice']['furiaCenter'];
type TSeries = NonNullable<TCenter['feed']>['next'][number];

const Series = ({ series, live }: { series: TSeries; live: boolean }) => {
  const { t } = useTranslation('sidebar');
  return (
    <section className="w-full space-y-2 rounded-xl border border-white/10 bg-gradient-to-br from-amber-400/10 to-white/[.025] p-3">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span className={live ? 'font-bold text-red-400' : ''}>
          {live ? t('furiaLive') : t('furiaRecent')}
        </span>
        {series.event}
      </div>
      <div className="flex items-center justify-between gap-2 font-semibold">
        <span className="text-amber-100">FURIA</span>
        <strong className="text-xl text-amber-300">
          {series.score ?? '—'}
        </strong>
        <span>{series.opponent}</span>
      </div>
      {series.maps.map((map) => (
        <div
          key={map.position}
          className="flex items-center justify-between gap-2 border-t border-white/10 pt-2 text-xs"
        >
          <span>{map.name || t('furiaMap', { n: map.position })}</span>
          <span>{map.score}</span>
          <span className={map.live ? 'text-red-400' : 'text-muted-foreground'}>
            {map.live ? t('furiaLive') : (map.winner ?? '—')}
          </span>
        </div>
      ))}
    </section>
  );
};

const alertKey = 'revo-furia-alerts';
export const FuriaCenter = ({
  start,
  opponent,
  offset,
  onUpcoming
}: {
  onUpcoming?: (match: { start: number; opponent: string } | undefined) => void;
  start?: number;
  opponent?: string;
  offset: number;
}) => {
  const { t } = useTranslation('sidebar');
  const voice = useCurrentVoiceChannelId();
  const [data, setData] = useState<TCenter>();
  const [open, setOpen] = useState(false);
  const [watch, setWatch] = useState<{ channel: number; id: number } | null>(
    null
  );
  const [alerts, setAlerts] = useState(
    () => localStorage.getItem(alertKey) !== 'off'
  );
  const [permission, setPermission] = useState(() =>
    'Notification' in window ? Notification.permission : 'denied'
  );
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const update = async () => {
      let delay = 60000;
      try {
        const next = await getTRPCClient().voice.furiaCenter.query();
        if (!active) return;
        if (next.feed?.live) delay = 15000;
        setData(next);
        setFailed(false);
      } catch {
        if (active) setFailed(true);
      } finally {
        if (active) timer = setTimeout(update, delay);
      }
    };
    update();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [voice, open]);
  const feed = data?.feed;
  const live = feed?.live;
  const next = feed?.next[0];
  useEffect(() => {
    onUpcoming?.(
      next ? { start: next.start, opponent: next.opponent } : undefined
    );
  }, [next, onUpcoming]);
  const when = start ?? next?.start;
  const rival = opponent || next?.opponent;
  useEffect(() => {
    if (!alerts || !when) return;
    const notify = () => {
      const remaining = when - Date.now() - offset;
      if (remaining <= 0 || remaining > 900000) return;
      if (localStorage.getItem('revo-last-furia-alert') === String(when))
        return;
      localStorage.setItem('revo-last-furia-alert', String(when));
      const body = t('furiaSoon', {
        minutes: Math.ceil(remaining / 60000),
        opponent: rival || 'TBD'
      });
      toast(body, { duration: 15000 });
      if ('Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification('REVO · FURIA', {
            body,
            tag: 'revo-furia',
            icon: '/furia/furia-mark.webp'
          });
        } catch {
          return;
        }
      }
    };
    notify();
    const timer = setInterval(notify, 10000);
    window.addEventListener('focus', notify);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', notify);
    };
  }, [alerts, when, rival, offset, t]);
  const invited = !!voice && data?.watching === voice;
  const join = async () => {
    if (!voice || !live?.url) return;
    try {
      if (!invited)
        await getTRPCClient().voice.furiaWatch.mutate({
          channelId: voice,
          match: live.id
        });
      setWatch({ channel: voice, id: live.id });
      setData((prev) => (prev ? { ...prev, watching: voice } : prev));
    } catch {
      toast.error(t('furiaWatchDenied'));
    }
  };
  const url = live?.url ? new URL(live.url) : null;
  const embed =
    url?.hostname === 'www.youtube.com'
      ? 'https://www.youtube.com/embed/' +
        url.searchParams.get('v') +
        '?autoplay=1'
      : url
        ? 'https://player.twitch.tv/?channel=' +
          url.pathname.slice(1) +
          '&parent=' +
          encodeURIComponent(location.hostname)
        : null;
  const playing =
    !!voice &&
    live &&
    watch?.channel === voice &&
    watch.id === live.id &&
    invited &&
    embed;
  const events = feed?.next.filter(
    (m, i, items) => items.findIndex((item) => item.event === m.event) === i
  );
  return (
    <>
      <button
        className="flex w-full shrink-0 items-center gap-1.5 px-4 py-1.5 text-xs text-amber-300 hover:bg-white/5"
        onClick={() => {
          if (invited && voice && live)
            setWatch({ channel: voice, id: live.id });
          setOpen(true);
        }}
      >
        <Radio size={14} />
        {invited
          ? t('furiaJoin')
          : live
            ? 'FURIA ' + (live.score ?? '') + ' ' + live.opponent
            : t('furiaCenter')}
        <ChevronRight className="ml-auto" size={14} />
      </button>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          setOpen(value);
          if (!value) setWatch(null);
        }}
      >
        <DialogContent
          close={() => {
            setOpen(false);
            setWatch(null);
          }}
          aria-describedby={undefined}
          className={
            'max-h-[90vh] overflow-y-auto ' +
            (playing ? 'sm:max-w-4xl' : 'sm:max-w-lg')
          }
        >
          <DialogTitle className="flex items-center gap-3">
            <img
              alt=""
              className="size-8 invert"
              src="/furia/furia-mark.webp"
            />
            {t('furiaCenter')}
          </DialogTitle>
          <button
            className="flex items-center gap-2 text-left text-xs"
            aria-pressed={alerts}
            onClick={async () => {
              const value = !alerts;
              setAlerts(value);
              localStorage.setItem(alertKey, value ? 'on' : 'off');
              if (
                value &&
                'Notification' in window &&
                Notification.permission === 'default'
              )
                setPermission(await Notification.requestPermission());
            }}
          >
            {alerts ? (
              <Bell className="text-amber-300" size={16} />
            ) : (
              <BellOff size={16} />
            )}
            {t(alerts ? 'furiaAlertsOn' : 'furiaAlertsOff')}
          </button>
          {alerts && permission === 'default' && (
            <button
              type="button"
              className="text-left text-xs text-amber-300"
              onClick={async () =>
                setPermission(await Notification.requestPermission())
              }
            >
              {t('furiaSystem')}
            </button>
          )}
          {alerts && permission === 'denied' && (
            <p className="text-xs text-muted-foreground">{t('furiaLocal')}</p>
          )}
          {failed || data?.status === 'offline' ? (
            <p className="text-sm">{t('furiaFeedError')}</p>
          ) : data?.status === 'disabled' ? (
            <p className="text-sm">{t('furiaFeedOff')}</p>
          ) : null}
          {live && <Series series={live} live />}
          {live?.url && (
            <>
              {playing ? (
                <iframe
                  title="FURIA"
                  src={embed ?? undefined}
                  className="aspect-video min-h-[300px] w-full rounded-lg"
                  allow="autoplay; fullscreen"
                  allowFullScreen
                />
              ) : (
                <Button disabled={!voice} onClick={join}>
                  {t(
                    !voice
                      ? 'furiaNeedRoom'
                      : invited
                        ? 'furiaJoin'
                        : 'furiaWatch'
                  )}
                </Button>
              )}
              <a
                className="text-xs underline"
                target="_blank"
                rel="noopener noreferrer"
                href={live.url}
              >
                {t('furiaStream')}
              </a>
            </>
          )}
          {live && !live.url && <p className="text-sm">{t('furiaNoStream')}</p>}
          {feed?.recent && <Series series={feed.recent} live={false} />}
          <section>
            <h3 className="mb-2 font-semibold">{t('furiaEvents')}</h3>
            {events?.length ? (
              events.map((m) => (
                <div
                  className="mb-2 flex justify-between gap-4 text-xs"
                  key={m.id}
                >
                  <span>{m.event}</span>
                  <time>
                    {new Date(m.start).toLocaleString(undefined, {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </time>
                </div>
              ))
            ) : (
              <p className="text-xs">
                {when
                  ? new Date(when).toLocaleString() +
                    ' · FURIA × ' +
                    (rival || 'TBD')
                  : t('furiaPending')}
              </p>
            )}
          </section>
          <div className="flex justify-between text-xs text-muted-foreground">
            <a
              target="_blank"
              rel="noopener noreferrer"
              href="https://www.hltv.org/team/8297/furia"
            >
              HLTV ↗
            </a>
            {feed && (
              <a
                target="_blank"
                rel="noopener noreferrer"
                href="https://pandascore.co/"
              >
                PandaScore ↗
              </a>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

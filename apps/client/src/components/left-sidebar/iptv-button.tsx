import {
  setActiveFullscreenPluginId,
  setDmsOpen
} from '@/features/server/actions';
import { setSelectedChannelId } from '@/features/server/channels/actions';
import {
  useChannelById,
  useCurrentVoiceChannelId
} from '@/features/server/channels/hooks';
import {
  useCan,
  useHiddenPluginComponents,
  useServerId,
  useSidebarPluginPages
} from '@/features/server/hooks';
import {
  usePluginCommands,
  usePluginComponentsBySlot,
  usePluginNames
} from '@/features/server/plugins/hooks';
import { canUsePluginCapabilitySelector } from '@/features/server/selectors';
import { setThreadsOpen } from '@/features/server/threads/actions';
import { useOwnUserId } from '@/features/server/users/hooks';
import { useVoiceChannelExternalStreamsList } from '@/features/server/voice/hooks';
import type { IRootState } from '@/features/store';
import {
  isIptv,
  readStations,
  stationCatalog,
  type TStation,
  type TStationView
} from '@/helpers/iptv';
import { getTRPCClient } from '@/lib/trpc';
import { Permission, PluginCapabilityType, PluginSlot } from '@sharkord/shared';
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Input
} from '@sharkord/ui';
import {
  Baby,
  Clapperboard,
  Clock,
  Film,
  Layers,
  LayoutGrid,
  Music2,
  Newspaper,
  Play,
  RefreshCw,
  Search,
  Star,
  Trophy,
  Tv,
  X
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { toast } from 'sonner';

const favoritesFor = (key: string): Set<string> => {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (Array.isArray(stored))
      return new Set(stored.filter((v) => typeof v === 'string'));
  } catch {
    /* storage can be unavailable */
  }
  return new Set();
};

const Catalog = ({
  pluginId,
  storageKey,
  close
}: {
  pluginId: string;
  storageKey: string;
  close: () => void;
}) => {
  const { t } = useTranslation('sidebar');
  const voice = useCurrentVoiceChannelId();
  const room = useChannelById(voice ?? -1);
  const streams = useVoiceChannelExternalStreamsList(voice ?? -1);
  const active = streams.some((stream) => stream.pluginId === pluginId);
  const [stations, setStations] = useState<TStation[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [view, setView] = useState<TStationView>({ type: 'all' });
  const [favorites, setFavorites] = useState(() => favoritesFor(storageKey));
  const [limit, setLimit] = useState(60);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const client = getTRPCClient();
        const result = await client.plugins.executeAction.mutate({
          pluginId,
          actionName: 'getChannels',
          payload: { refresh: reload > 0 }
        });
        if (active) setStations(readStations(result));
      } catch {
        if (active) setFailed(true);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [pluginId, reload]);

  const catalog = useMemo(
    () => stationCatalog(stations, query, favorites),
    [stations, query, favorites]
  );
  const topicLabels = {
    movies: [t('tvMovies'), Film],
    series: [t('tvSeries'), Clapperboard],
    sports: [t('tvSports'), Trophy],
    kids: [t('tvKids'), Baby],
    news: [t('tvNews'), Newspaper],
    music: [t('tvMusic'), Music2],
    nonstop: [t('tvNonstop'), Clock]
  } as const;
  const options: {
    view: TStationView;
    label: string;
    list: TStation[];
    Icon: typeof Tv;
  }[] = [
    {
      view: { type: 'all' },
      label: t('tvAll'),
      list: catalog.all,
      Icon: LayoutGrid
    },
    {
      view: { type: 'stars' },
      label: t('tvStars'),
      list: catalog.stars,
      Icon: Star
    }
  ];
  for (const [id, [label, Icon]] of Object.entries(topicLabels)) {
    const topic = id as keyof typeof topicLabels;
    const list = catalog.sections.get(topic);
    if (list)
      options.push({ view: { type: 'topic', id: topic }, label, list, Icon });
  }
  const groupNames = new Map([
    ['canais completo(sd,hd,fhd,4k)', t('tvFullList')],
    ['canais internacionais', t('tvInternational')],
    ['canais 24h', t('tvNonstop')],
    ['canais sd', t('tvStandard')],
    ['radios', t('tvRadio')],
    ['adultos', t('tvAdult')]
  ]);
  const groupLabel = (name: string) => {
    if (!name) return t('tvUncategorized');
    return groupNames.get(name.toLowerCase()) ?? name;
  };
  const groupStart = options.length;
  for (const category of catalog.categories) {
    options.push({
      view: { type: 'category', id: category.id },
      label: groupLabel(category.name),
      list: category.stations,
      Icon: Layers
    });
  }
  const selected = options.findIndex(
    (o) =>
      o.view.type === view.type &&
      (!('id' in view) || ('id' in o.view && o.view.id === view.id))
  );
  const current = options[selected] ?? options[0]!;
  const filtered = current.list;
  const select = (next: TStationView) => {
    setView(next);
    setLimit(60);
  };
  const clear = () => {
    select({ type: 'all' });
    setQuery('');
  };
  const hasFilters = !!query || view.type !== 'all';
  const toggle = (key: string) => {
    const next = new Set(favorites);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setFavorites(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify([...next]));
    } catch {
      toast.warning(t('tvStorage'));
    }
  };
  const play = async (station?: TStation) => {
    if (!voice || busy) return;
    setBusy(true);
    try {
      const client = getTRPCClient();
      await client.plugins.executeAction.mutate({
        pluginId,
        actionName: station ? 'playChannel' : 'stopStream',
        payload: station ? { id: station.id } : undefined,
        channelId: voice
      });
      toast.success(
        station ? t('tvRequested', { name: station.name }) : t('tvStopped')
      );
      close();
    } catch {
      toast.error(t('tvError'));
    } finally {
      setBusy(false);
    }
  };
  const refresh = () => {
    clear();
    setStations([]);
    setFailed(false);
    setLoading(true);
    setReload((n) => n + 1);
  };
  const visible = filtered.slice(0, limit);
  return (
    <>
      <p className="text-sm text-muted-foreground">
        {voice ? t('tvRoom', { room: room?.name ?? '' }) : t('tvJoin')}
      </p>
      {active && (
        <Button variant="outline" disabled={busy} onClick={() => play()}>
          {t('tvStop')}
        </Button>
      )}

      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9 pr-9"
            placeholder={t('tvSearch')}
            aria-label={t('tvSearch')}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(60);
            }}
          />
          {query && (
            <button
              aria-label={t('tvClearQuery')}
              className="absolute top-1/2 right-2 -translate-y-1/2 p-1"
              onClick={() => {
                setQuery('');
                setLimit(60);
              }}
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        <Button
          size="icon"
          variant="outline"
          aria-label={t('tvRefresh')}
          title={t('tvRefresh')}
          disabled={loading || busy}
          onClick={refresh}
        >
          <RefreshCw className={loading ? 'animate-spin' : ''} />
        </Button>
      </div>
      {loading && <p role="status">{t('tvLoading')}</p>}
      {failed && <p role="alert">{t('tvError')}</p>}
      {!failed && !loading && (
        <div className="grid min-w-0 gap-3 sm:grid-cols-[13rem_minmax(0,1fr)]">
          <nav
            aria-label={t('tvCategories')}
            className="hidden sm:block h-[min(54vh,30rem)] overflow-y-auto rounded-xl border bg-muted/20 p-2"
          >
            {options.map(({ label, Icon, view: choice, list }, index) => (
              <div key={index}>
                {(index === 2 || index === groupStart) && (
                  <h3 className="mt-3 mb-1 border-t px-2 pt-3 text-xs font-semibold text-muted-foreground">
                    {index === groupStart ? t('tvSource') : t('tvThemes')}
                  </h3>
                )}
                <button
                  type="button"
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted aria-pressed:bg-violet-500/20 aria-pressed:text-violet-300"
                  aria-pressed={index === selected}
                  onClick={() => select(choice)}
                >
                  <Icon className="size-4 shrink-0" />
                  <span className="min-w-0 flex-1 break-words">{label}</span>
                  <span className="text-xs tabular-nums opacity-75">
                    {list.length}
                  </span>
                </button>
              </div>
            ))}
          </nav>
          <select
            className="w-full min-w-0 rounded-lg border bg-background p-2 text-sm sm:hidden"
            aria-label={t('tvCategories')}
            value={selected}
            onChange={(e) => select(options[Number(e.target.value)]!.view)}
          >
            {options.map(({ label, list }, i) => (
              <option value={i} key={i}>
                {i >= groupStart ? t('tvSource') + ' · ' : ''}
                {label} ({list.length})
              </option>
            ))}
          </select>
          <section className="flex min-w-0 flex-col gap-2 sm:h-[min(54vh,30rem)]">
            <div className="flex items-center justify-between gap-2 min-h-8">
              <h3
                className="min-w-0 break-words text-sm font-semibold"
                aria-live="polite"
              >
                {current.label}{' '}
                <span className="text-muted-foreground">
                  ({filtered.length})
                </span>
              </h3>
              {hasFilters && (
                <button
                  className="shrink-0 text-xs font-medium text-violet-300 hover:underline"
                  onClick={clear}
                >
                  {t('tvClear')}
                </button>
              )}
            </div>
            {view.type === 'topic' &&
              (view.id === 'movies' || view.id === 'series') && (
                <p className="text-xs text-muted-foreground">{t('tvLinear')}</p>
              )}
            <div
              key={selected + '|' + query}
              className="space-y-1 overflow-y-auto max-h-[42vh] sm:max-h-none text-sm"
            >
              {!filtered.length && (
                <div className="rounded-lg bg-muted/30 p-5 text-center text-sm text-muted-foreground">
                  {view.type === 'stars' && !query
                    ? t('tvNoStars')
                    : t('tvEmpty')}
                  {query && catalog.all.length > 0 && (
                    <Button
                      className="mt-3 w-full"
                      variant="outline"
                      onClick={() => select({ type: 'all' })}
                    >
                      {t('tvShowAll', { count: catalog.all.length })}
                    </Button>
                  )}
                </div>
              )}
              {visible.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center gap-2 rounded-lg bg-muted/50 p-2"
                >
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-pressed={favorites.has(s.key)}
                    aria-label={t(
                      favorites.has(s.key) ? 'tvUnstar' : 'tvStar',
                      { name: s.name }
                    )}
                    onClick={() => toggle(s.key)}
                  >
                    <Star
                      className={
                        favorites.has(s.key)
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-muted-foreground'
                      }
                    />
                  </Button>
                  <div className="min-w-0 flex-1">
                    <div title={s.name} className="truncate font-medium">
                      {s.name}
                    </div>
                    <div
                      title={s.group}
                      className="truncate text-xs text-muted-foreground"
                    >
                      {groupLabel(s.group)}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!voice || busy}
                    onClick={() => play(s)}
                  >
                    <Play />
                    {t('tvPlay')}
                  </Button>
                </div>
              ))}
              {filtered.length > limit && (
                <Button variant="ghost" onClick={() => setLimit((n) => n + 60)}>
                  {t('tvMore')}
                </Button>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
};

export const IptvButton = () => {
  const { t } = useTranslation('sidebar');
  const [open, setOpen] = useState(false);
  const can = useCan();
  const voice = useCurrentVoiceChannelId();
  const streams = useVoiceChannelExternalStreamsList(voice ?? -1);
  const active = streams.find((s) => isIptv(s.pluginId));
  const pages = useSidebarPluginPages();
  const nativePage = pages.find((p) => isIptv(p.pluginId));
  const names = usePluginNames();
  const top = usePluginComponentsBySlot(PluginSlot.TOPBAR_RIGHT);
  const commands = usePluginCommands();
  const hidden = useHiddenPluginComponents();
  const ids = Object.keys({ ...names, ...commands, ...top });
  const pluginId = ids.find(isIptv);
  const browse = useSelector((state: IRootState) =>
    canUsePluginCapabilitySelector(
      state,
      pluginId ?? 'iptv',
      PluginCapabilityType.ACTION,
      'getChannels'
    )
  );
  const server = useServerId();
  const user = useOwnUserId();
  const storageKey = JSON.stringify(['revo-tv', server, user, pluginId]);
  const allowed = can(Permission.USE_PLUGINS) && browse;
  const disabled = hidden.includes(pluginId + ':' + PluginSlot.TOPBAR_RIGHT);
  let body = <p>{t('tvMissing')}</p>;
  if (!allowed || disabled) body = <p>{t('tvBlocked')}</p>;
  else if (pluginId)
    body = (
      <Catalog
        key={storageKey}
        storageKey={storageKey}
        pluginId={pluginId}
        close={() => setOpen(false)}
      />
    );
  return (
    <>
      <button
        type="button"
        className="flex w-full items-center gap-2 rounded-lg border border-violet-400/20 bg-violet-400/10 px-2 py-2 text-sm font-semibold text-violet-200 hover:bg-violet-400/20"
        onClick={() => {
          if (nativePage) {
            setActiveFullscreenPluginId(nativePage.pluginId, nativePage.pageId);
            return;
          }
          setOpen(true);
        }}
      >
        <Tv className="size-4" />
        {t('tvTitle')}
        {active && (
          <span className="ml-auto size-2 rounded-full bg-emerald-400" />
        )}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          close={() => setOpen(false)}
          className="max-h-[92vh] overflow-auto p-4 sm:max-w-4xl sm:p-6"
          aria-describedby={undefined}
        >
          <DialogTitle className="flex items-center gap-2">
            <Tv />
            {t('tvTitle')}
          </DialogTitle>
          {active && voice && (
            <Button
              onClick={() => {
                setDmsOpen(false);
                setThreadsOpen(false);
                setActiveFullscreenPluginId(undefined);
                setSelectedChannelId(voice);
                setOpen(false);
              }}
            >
              {t('tvWatch')}
            </Button>
          )}
          {open && body}
        </DialogContent>
      </Dialog>
    </>
  );
};

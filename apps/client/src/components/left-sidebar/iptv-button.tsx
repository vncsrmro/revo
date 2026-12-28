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
  filterStations,
  isIptv,
  readStations,
  type TStation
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
import { Play, RefreshCw, Star, Tv } from 'lucide-react';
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
  const [group, setGroup] = useState('');
  const [onlyStars, setOnlyStars] = useState(false);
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

  const groups = useMemo(() => {
    const names = new Set(stations.map((s) => s.group));
    names.delete('');
    const sorted = [...names];
    return sorted.sort((a, b) => a.localeCompare(b));
  }, [stations]);
  const filtered = useMemo(
    () =>
      filterStations(stations, query, group, onlyStars ? favorites : undefined),
    [stations, query, group, onlyStars, favorites]
  );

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
    setGroup('');
    setLimit(60);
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
      <div className="flex flex-wrap gap-2">
        <Input
          className="min-w-36 flex-1"
          type="search"
          placeholder={t('tvSearch')}
          aria-label={t('tvSearch')}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(60);
          }}
        />
        <select
          className="rounded-md border bg-background px-2 text-sm max-w-44"
          aria-label={t('tvGroups')}
          value={group}
          onChange={(e) => {
            setGroup(e.target.value);
            setLimit(60);
          }}
        >
          <option value="">{t('tvGroups')}</option>
          {groups.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        <Button
          size="icon"
          variant="outline"
          aria-label={t('tvStars')}
          title={t('tvStars')}
          aria-pressed={onlyStars}
          onClick={() => {
            setOnlyStars(!onlyStars);
            setLimit(60);
          }}
        >
          <Star className={onlyStars ? 'fill-amber-400 text-amber-400' : ''} />
        </Button>
        <Button
          size="icon"
          variant="outline"
          aria-label={t('tvRefresh')}
          title={t('tvRefresh')}
          disabled={loading || busy}
          onClick={refresh}
        >
          <RefreshCw />
        </Button>
      </div>
      <div className="space-y-1 overflow-y-auto max-h-[48vh] text-sm">
        {loading && <p role="status">{t('tvLoading')}</p>}
        {failed && <p role="alert">{t('tvError')}</p>}
        {!loading && !failed && !filtered.length && <p>{t('tvEmpty')}</p>}
        {visible.map((s) => (
          <div
            key={s.id}
            className="flex items-center gap-2 rounded-lg bg-muted/50 p-2"
          >
            <Button
              variant="ghost"
              size="icon"
              aria-pressed={favorites.has(s.key)}
              aria-label={t('tvStars') + ' · ' + s.name}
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
              <div className="truncate font-medium">{s.name}</div>
              <div className="truncate text-xs text-muted-foreground">
                {s.group}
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
          className="max-h-[90vh] overflow-auto sm:max-w-xl"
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

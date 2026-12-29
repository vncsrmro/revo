import { useServerId, useVoiceUsersByChannelId } from '@/features/server/hooks';
import { useOwnUserId } from '@/features/server/users/hooks';
import {
  useOwnVoiceState,
  useSpeakingState
} from '@/features/server/voice/hooks';
import { getTRPCClient } from '@/lib/trpc';
import { detectGame } from '@sharkord/shared';
import { Popover, PopoverContent, PopoverTrigger } from '@sharkord/ui';
import { Gamepad2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

type TDesktop = {
  steamGame?: () => Promise<number>;
  listAudioSources?: () => Promise<{ name: string }[]>;
  gameOverlay?: (data: object | null) => Promise<void>;
};
const desktop = (window as Window & { __revoDesktop?: TDesktop }).__revoDesktop;
const defaults = {
  enabled: false,
  share: false,
  corner: 0,
  scale: 100,
  opacity: 85
};
const readSettings = (key: string) => {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? '{}');
    return {
      ...defaults,
      ...data,
      enabled: data.enabled === true,
      share: data.share === true
    } as typeof defaults;
  } catch {
    return defaults;
  }
};
let operations = Promise.resolve();
const send = (data: object | null, message: string) => {
  operations = operations
    .then(() => desktop?.gameOverlay?.(data))
    .catch(() => {
      toast.error(message, { id: 'overlay' });
    });
};

const Speaking = ({
  id,
  report
}: {
  id: number;
  report: (id: number, value: boolean) => void;
}) => {
  const { isActivelySpeaking } = useSpeakingState(id);
  useEffect(() => {
    report(id, isActivelySpeaking);
    return () => report(id, false);
  }, [report, id, isActivelySpeaking]);
  return null;
};

const Overlay = ({
  channelId,
  music,
  settings
}: {
  channelId: number;
  music: string;
  settings: typeof defaults;
}) => {
  const { t } = useTranslation('sidebar');
  const users = useVoiceUsersByChannelId(channelId);
  const { micMuted } = useOwnVoiceState();
  const [speaking, setSpeaking] = useState<number[]>([]);
  const report = useCallback(
    (id: number, on: boolean) =>
      setSpeaking((prev) =>
        prev.includes(id) === on
          ? prev
          : on
            ? [...prev, id]
            : prev.filter((x) => x !== id)
      ),
    []
  );
  const [notice, setNotice] = useState('');
  const previous = useRef(users);
  useEffect(() => {
    const events = [
      ...users
        .filter((u) => !previous.current.some((p) => p.id === u.id))
        .map((u) => t('gameJoined', { name: u.name })),
      ...previous.current
        .filter((p) => !users.some((u) => u.id === p.id))
        .map((u) => t('gameLeft', { name: u.name }))
    ];
    previous.current = users;
    if (events.length) setNotice(events.join(' · '));
  }, [users, t]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 4000);
    return () => clearTimeout(timer);
  }, [notice]);
  const names = users
    .filter((u) => speaking.includes(u.id) && !u.state.micMuted)
    .map((u) => u.name)
    .join(', ');
  useEffect(() => {
    send(
      {
        corner: settings.corner,
        scale: settings.scale,
        opacity: settings.opacity,
        muted: micMuted,
        mic: t(micMuted ? 'gameMicOff' : 'gameMicOn'),
        speakers: names ? '● ' + names.slice(0, 160) : '',
        notice: notice.slice(0, 160),
        music: music ? '♫ ' + music.slice(0, 140) : ''
      },
      t('overlayError')
    );
  }, [micMuted, names, notice, music, settings, t]);
  useEffect(() => () => send(null, t('overlayError')), [t]);
  return (
    <>
      {users.map((u) => (
        <Speaking key={u.id} id={u.id} report={report} />
      ))}
    </>
  );
};

export const GameTools = ({
  channelId,
  music
}: {
  channelId: number;
  music: string;
}) => {
  const key = JSON.stringify(['revo-games', useServerId(), useOwnUserId()]);
  return (
    <GamePanel key={key} storageKey={key} channelId={channelId} music={music} />
  );
};
const GamePanel = ({
  storageKey: key,
  channelId,
  music
}: {
  storageKey: string;
  channelId: number;
  music: string;
}) => {
  const { t } = useTranslation('sidebar');
  const [settings, set] = useState(() => readSettings(key));
  const change = (patch: Partial<typeof defaults>) => {
    const updated = { ...settings, ...patch };
    set(updated);
    try {
      localStorage.setItem(key, JSON.stringify(updated));
    } catch {
      toast.error(t('overlayError'));
    }
  };
  const { share, enabled } = settings;
  const [game, setGame] = useState('');
  const last = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    let active = true;
    let pending = false;
    const sync = async () => {
      if (pending || !desktop) return;
      pending = true;
      try {
        const name = share
          ? detectGame(
              (await desktop.steamGame?.().catch(() => 0)) ?? 0,
              (await desktop.listAudioSources?.().catch(() => [])) ?? []
            )
          : null;
        if (!active) return;
        setGame(name ?? '');
        if (name !== last.current) {
          await getTRPCClient().voice.game.mutate({ channelId, name });
          if (active) last.current = name;
        }
      } catch {
        if (active) last.current = undefined;
      } finally {
        pending = false;
      }
    };
    last.current = undefined;
    sync();
    const timer = setInterval(sync, 12000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [share, channelId]);
  if (!desktop) return null;
  return (
    <>
      <Popover>
        <PopoverTrigger asChild>
          <button className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-accent">
            <Gamepad2 size={16} />
            {t('gameSettings')}
            {enabled && (
              <span className="ml-auto size-2 rounded-full bg-emerald-400" />
            )}
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-72 space-y-3 text-sm" align="start">
          <strong>{t('gameSettings')}</strong>
          <label className="flex gap-2">
            <input
              type="checkbox"
              checked={share}
              onChange={(e) => change({ share: e.target.checked })}
            />
            {t('gameShare')}
          </label>
          <p className="text-xs text-muted-foreground">
            {game || t('gamePrivacy')}
          </p>
          <label className="flex gap-2">
            <input
              type="checkbox"
              disabled={!desktop.gameOverlay}
              checked={enabled && !!desktop.gameOverlay}
              onChange={(e) => change({ enabled: e.target.checked })}
            />
            {t('overlayEnable')}
          </label>
          {!desktop.gameOverlay && (
            <p className="text-xs">{t('overlayUpdate')}</p>
          )}
          {enabled && desktop.gameOverlay && (
            <>
              <select
                value={settings.corner}
                aria-label={t('overlayPosition')}
                className="w-full rounded border bg-background p-1"
                onChange={(e) => change({ corner: Number(e.target.value) })}
              >
                {t('overlayCorners')
                  .split(',')
                  .map((label: string, i: number) => (
                    <option value={i} key={label}>
                      {label}
                    </option>
                  ))}
              </select>
              {(['scale', 'opacity'] as const).map((field) => (
                <label className="block" key={field}>
                  {t(field === 'scale' ? 'overlaySize' : 'overlayOpacity')} ·{' '}
                  {settings[field]}%
                  <input
                    className="w-full"
                    type="range"
                    min={field === 'scale' ? 75 : 25}
                    max={field === 'scale' ? 150 : 100}
                    step={5}
                    value={settings[field]}
                    onChange={(e) =>
                      change({ [field]: e.target.valueAsNumber })
                    }
                  />
                </label>
              ))}
            </>
          )}
        </PopoverContent>
      </Popover>
      {enabled && desktop.gameOverlay && (
        <Overlay channelId={channelId} settings={settings} music={music} />
      )}
    </>
  );
};

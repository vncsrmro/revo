import {
  useChannelById,
  useChannels,
  useCurrentVoiceChannelId
} from '@/features/server/channels/hooks';
import { useCan } from '@/features/server/hooks';
import { useOwnUserId, useUserById } from '@/features/server/users/hooks';
import { useVoice } from '@/features/server/voice/hooks';
import { externalSearch, parseMusicLink } from '@/helpers/music';
import { getTRPCClient, type TRouterOutputs } from '@/lib/trpc';
import { Permission } from '@sharkord/shared';
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Input
} from '@sharkord/ui';
import {
  ArrowUp,
  Bot,
  ExternalLink,
  ListMusic,
  Music2,
  Play,
  Plus,
  Search,
  SkipForward,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useVolumeControl } from '../voice-provider/volume-control-context';
import { GameTools } from './game-tools';
import { useMusicClock } from './use-music-clock';

type TSession = TRouterOutputs['voice']['music'];
type TResults = TRouterOutputs['voice']['musicSearch'];
type TCommand =
  | { action: 'move'; target: number; session: string }
  | { action: 'disconnect'; session: string }
  | { action: 'add'; id: string }
  | { action: 'vote' | 'up' | 'remove'; token: string };

const Player = ({
  track,
  startedAt
}: {
  track: TSession['entries'][number];
  startedAt: number;
}) => {
  const frame = useMusicClock(track.id.startsWith('sc:'), startedAt);
  const [start] = useState(() =>
    Math.max(0, Math.floor((performance.now() - startedAt) / 1000))
  );
  const source = track.id.startsWith('sc:')
    ? 'https://w.soundcloud.com/player/?auto_play=true&url=' +
      encodeURIComponent('https://soundcloud.com/' + track.id.slice(3))
    : 'https://www.youtube.com/embed/' +
      track.id +
      '?autoplay=1&playsinline=1&enablejsapi=1&origin=' +
      encodeURIComponent(window.location.origin) +
      '&start=' +
      start;
  return (
    <iframe
      ref={frame}
      title={track.title}
      key={track.token}
      className="aspect-video min-h-[200px] w-full rounded-xl bg-black"
      src={source}
      allow="autoplay; encrypted-media; fullscreen"
      referrerPolicy="strict-origin-when-cross-origin"
    />
  );
};

const MusicRoom = ({
  channelId,
  session,
  failed,
  refresh,
  muted,
  toggle
}: {
  channelId: number;
  session?: TSession;
  failed: boolean;
  refresh: () => Promise<void>;
  muted: boolean;
  toggle: () => void;
}) => {
  const { t } = useTranslation('sidebar');
  const me = useOwnUserId();
  const room = useChannelById(channelId);
  const can = useCan();
  const channels = useChannels();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<TResults>();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [searching, setSearching] = useState(false);

  const searchSequence = useRef(0);
  const current = session?.entries[0];
  const submitter = useUserById(current?.addedBy ?? null);
  const next = session?.entries.slice(1) ?? [];
  const input = query.trim();
  const link = parseMusicLink(input);
  const invalidLink = !link && /^https?:\/\//i.test(input);
  const search = async () => {
    if (input.length < 2 || input.length > 100 || searching) return;
    const request = ++searchSequence.current;
    setSearching(true);
    setError(false);
    try {
      const client = getTRPCClient();
      const data = await client.voice.musicSearch.query({ q: input });
      if (request === searchSequence.current) setResults(data);
    } catch {
      if (request === searchSequence.current) setError(true);
    } finally {
      if (request === searchSequence.current) setSearching(false);
    }
  };
  const reset = (text: string) => {
    searchSequence.current++;
    setSearching(false);
    setError(false);
    setResults(undefined);
    setQuery(text);
  };
  const send = async (command: TCommand) => {
    if (busy) return;
    setBusy(true);
    try {
      const client = getTRPCClient();
      const started = await client.voice.musicAction.mutate({
        channelId,
        command
      });
      if (command.action === 'add') {
        if (!started) toast.success(t('musicQueued'));
        reset('');
      }
      await refresh();
    } catch {
      toast.error(
        t(command.action === 'move' ? 'musicMoveFailed' : 'musicActionError')
      );
    } finally {
      setBusy(false);
    }
  };
  const addLabel = current ? t('musicQueueAdd') : t('musicPlay');
  const ActionIcon = current ? Plus : Play;
  return (
    <>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (busy || invalidLink) return;
          if (link) send({ action: 'add', id: link });
          else if (session?.searchEnabled) search();
        }}
      >
        <Input
          autoFocus
          value={query}
          maxLength={500}
          className="min-w-0 flex-1"
          type="search"
          placeholder={t('musicPlaceholder')}
          aria-label={t('musicPlaceholder')}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
          onChange={(e) => reset(e.target.value)}
        />
        {link ? (
          <Button disabled={!session || busy}>
            <ActionIcon />
            {addLabel}
          </Button>
        ) : (
          session?.searchEnabled && (
            <Button
              disabled={
                searching ||
                input.length < 2 ||
                input.length > 100 ||
                invalidLink
              }
            >
              <Search />
              {t('musicSearch')}
            </Button>
          )
        )}
      </form>
      {failed && <p role="alert">{t('musicOffline')}</p>}
      {invalidLink && <p role="alert">{t('musicBadLink')}</p>}
      {session && !session.searchEnabled && !link && !invalidLink && (
        <p className="text-sm text-muted-foreground">{t('musicNoKey')}</p>
      )}
      {input && !link && !invalidLink && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground">{t('musicElsewhere')}</span>
          {externalSearch(input).map(([name, url]) => (
            <a
              className="flex items-center gap-1 rounded-lg border px-2 py-1.5 hover:bg-muted"
              key={name}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {name}
              <ExternalLink className="size-3" />
            </a>
          ))}
        </div>
      )}
      {error && <p role="alert">{t('musicSearchError')}</p>}
      {searching && <p role="status">{t('musicSearching')}</p>}
      {current && session && (
        <div className="space-y-3 rounded-xl border border-violet-400/20 bg-violet-400/5 p-3">
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-violet-300">
                {room?.name} ·{' '}
                {current.id.startsWith('sc:') ? 'SoundCloud' : 'YouTube'}
              </p>
              <p className="truncate font-semibold" title={current.title}>
                {current.title}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {current.author} · {submitter?.name}
              </p>
            </div>
            <Button size="sm" onClick={toggle}>
              {muted ? t('musicListen') : t('musicLeave')}
            </Button>
          </div>
          {session.sessionId && (
            <div className="flex items-center gap-2">
              {can(Permission.MOVE_MEMBERS) && (
                <select
                  aria-label={t('musicMove')}
                  className="min-w-0 flex-1 rounded-md border bg-background p-2 text-sm"
                  disabled={busy}
                  value=""
                  onChange={(e) => {
                    if (e.target.value && session.sessionId)
                      send({
                        action: 'move',
                        target: Number(e.target.value),
                        session: session.sessionId
                      });
                  }}
                >
                  <option value="">{t('musicMove')}</option>
                  {channels
                    .filter(
                      (ch) =>
                        ch.type === 'VOICE' && ch.id !== channelId && !ch.isDm
                    )
                    .map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        {ch.name}
                      </option>
                    ))}
                </select>
              )}
              {can(Permission.MANAGE_USERS) && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    if (session.sessionId && window.confirm(t('musicConfirm')))
                      send({
                        action: 'disconnect',
                        session: session.sessionId
                      });
                  }}
                >
                  {t('musicDisconnect')}
                </Button>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={session.voted || busy}
              onClick={() => send({ action: 'vote', token: current.token })}
            >
              <SkipForward />
              {t('musicSkip')} {session.votes}/{session.required}
            </Button>
            {current.addedBy === me && (
              <Button
                size="sm"
                disabled={busy}
                variant="ghost"
                onClick={() => send({ action: 'remove', token: current.token })}
              >
                {t('musicEnd')}
              </Button>
            )}
          </div>
          {!current.seconds && (
            <p className="text-xs text-muted-foreground">{t('musicManual')}</p>
          )}
        </div>
      )}
      {results && (
        <section className="max-h-[33vh] space-y-2 overflow-y-auto">
          <h3 className="text-sm font-medium">YouTube · {results.length}</h3>
          {results.map((track) => (
            <div
              key={track.id}
              className="flex items-center gap-3 rounded-xl bg-muted/50 p-2"
            >
              <div className="min-w-0 flex-1">
                <div className="line-clamp-2 text-sm font-medium">
                  {track.title}
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  {track.author}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={
                  busy || session?.entries.some((e) => e.id === track.id)
                }
                onClick={() => send({ action: 'add', id: track.id })}
              >
                <ActionIcon />
                {addLabel}
              </Button>
            </div>
          ))}
        </section>
      )}
      {current && (
        <details>
          <summary className="cursor-pointer text-sm font-medium">
            <ListMusic className="mr-2 inline size-4" />
            {t('musicQueue')} ({next.length})
          </summary>
          {next.map((entry, index) => (
            <div
              className="flex items-center gap-2 border-b py-2 text-sm"
              key={entry.token}
            >
              <span className="min-w-0 flex-1 truncate">{entry.title}</span>
              {entry.addedBy === me && (
                <>
                  {next[index - 1]?.addedBy === me && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t('musicUp')}
                      disabled={busy}
                      onClick={() => send({ action: 'up', token: entry.token })}
                    >
                      <ArrowUp />
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={t('musicRemove')}
                    disabled={busy}
                    onClick={() =>
                      send({ action: 'remove', token: entry.token })
                    }
                  >
                    <X />
                  </Button>
                </>
              )}
            </div>
          ))}
        </details>
      )}
      {!current && !results && session && (
        <p className="text-xs text-muted-foreground">
          {t('musicHint', { room: room?.name ?? '' })}
        </p>
      )}
    </>
  );
};

const RoomLauncher = ({
  channelId,
  slot
}: {
  channelId: number;
  slot: HTMLDivElement | null;
}) => {
  const { t } = useTranslation('sidebar');
  const [open, setOpen] = useState(false);
  const { volumes, setVolume } = useVolumeControl();
  const { ownVoiceState } = useVoice();
  const muted = volumes['music-bot-muted'] === 1;
  const toggle = () => setVolume('music-bot-muted', muted ? 0 : 1);
  const [session, setSession] = useState<TSession & { startedAt: number }>();
  const [failed, setFailed] = useState(false);
  const sequence = useRef(0);
  const current = session?.entries[0];
  const refresh = useCallback(async () => {
    if (!channelId) return;
    const request = ++sequence.current;
    try {
      const client = getTRPCClient();
      const sent = performance.now();
      const data = await client.voice.music.query({ channelId });
      if (sequence.current !== request) return;
      setSession({
        ...data,
        startedAt:
          (sent + performance.now()) / 2 -
          (data.elapsedMs ?? data.offset * 1000)
      });

      setFailed(false);
    } catch {
      if (sequence.current === request) {
        setFailed(true);
        setSession(undefined);
      }
    }
  }, [channelId]);
  useEffect(() => {
    if (!channelId) return;
    const sub = getTRPCClient().voice.onMusicChanged.subscribe(undefined, {
      onData: (event) => {
        if (event.channelId === channelId) refresh();
      },
      onStarted: () => {
        refresh();
      }
    });
    refresh();
    const timer = setInterval(refresh, 10000);
    return () => {
      sub.unsubscribe();
      clearInterval(timer);
    };
  }, [refresh, channelId]);
  const startTime = session?.startedAt;
  useEffect(() => {
    if (!current?.seconds || startTime === undefined) return;
    const remaining = startTime + current.seconds * 1000 - performance.now();
    const timer = setTimeout(refresh, Math.max(200, remaining + 60));
    return () => clearTimeout(timer);
  }, [current?.seconds, startTime, refresh]);

  const close = () => {
    setOpen(false);
  };
  const bot = current && (
    <div className="flex items-center gap-1 rounded-lg bg-violet-400/10 p-1.5">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-w-0 flex-1 items-center gap-2 text-left"
      >
        <Bot className="size-6 shrink-0 text-violet-300" />
        <span className="min-w-0">
          <span className="block text-xs font-semibold">
            REVO Music <span className="text-[10px] text-violet-300">BOT</span>
          </span>
          <span
            className="block truncate text-xs text-muted-foreground"
            title={current.title}
          >
            {current.title}
          </span>
        </span>
      </button>
      <button
        type="button"
        aria-label={muted ? t('musicListen') : t('musicLeave')}
        onClick={toggle}
        className="rounded p-1 hover:bg-accent"
      >
        {muted ? (
          <VolumeX className="size-4 text-red-400" />
        ) : (
          <Volume2 className="size-4" />
        )}
      </button>
    </div>
  );
  return (
    <>
      <button
        type="button"
        className="flex w-full items-center gap-2 rounded-lg border border-violet-400/20 bg-violet-400/10 px-2 py-2 text-sm font-semibold text-violet-200 hover:bg-violet-400/20"
        onClick={() => setOpen(true)}
      >
        <Music2 className="size-4" />
        {t('musicLabel')}
      </button>
      {channelId > 0 && (
        <GameTools channelId={channelId} music={current?.title ?? ''} />
      )}
      {slot ? createPortal(bot, slot) : bot}
      {current &&
        !muted &&
        !ownVoiceState.soundMuted &&
        createPortal(
          <aside className="fixed bottom-4 right-4 z-40 w-[min(356px,92vw)] rounded-xl border bg-background p-2 shadow-xl">
            <div className="mb-2 flex items-center gap-2 text-xs">
              <Bot className="size-4 shrink-0 text-violet-300" />
              <button
                className="min-w-0 flex-1 truncate text-left"
                onClick={() => setOpen(true)}
              >
                {current.title}
              </button>
              <button
                type="button"
                className="rounded p-1 hover:bg-accent"
                aria-label={t('musicLeave')}
                onClick={toggle}
              >
                <VolumeX className="size-4" />
              </button>
            </div>
            <Player
              key={current.token}
              track={current}
              startedAt={session.startedAt}
            />
          </aside>,
          document.body
        )}
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!value) close();
        }}
      >
        <DialogContent
          className="max-h-[92vh] overflow-auto p-4 sm:max-w-xl sm:p-6"
          close={close}
          aria-describedby={undefined}
        >
          <DialogTitle className="flex items-center gap-2">
            <Music2 className="text-violet-400" />
            REVO Music
          </DialogTitle>
          {open && channelId ? (
            <MusicRoom
              channelId={channelId}
              session={session}
              failed={failed}
              refresh={refresh}
              muted={muted}
              toggle={toggle}
            />
          ) : (
            <p>{t('musicJoin')}</p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};

export const MusicButton = ({ slot }: { slot: HTMLDivElement | null }) => {
  const voice = useCurrentVoiceChannelId();
  return <RoomLauncher slot={slot} key={voice ?? 0} channelId={voice ?? 0} />;
};

import {
  useChannelById,
  useCurrentVoiceChannelId
} from '@/features/server/channels/hooks';
import { useOwnUserId, useUserById } from '@/features/server/users/hooks';
import { externalSearch, parseMusicLink } from '@/helpers/music';
import { getTRPCClient, type TRouterOutputs } from '@/lib/trpc';
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Input
} from '@sharkord/ui';
import {
  ArrowUp,
  ExternalLink,
  ListMusic,
  Music2,
  Play,
  Plus,
  Search,
  SkipForward,
  X
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

type TSession = TRouterOutputs['voice']['music'];
type TResults = TRouterOutputs['voice']['musicSearch'];
type TCommand =
  | { action: 'add'; id: string }
  | { action: 'vote' | 'up' | 'remove'; token: string };

const Player = ({
  track,
  offset
}: {
  track: TSession['entries'][number];
  offset: number;
}) => {
  const [start] = useState(offset);
  const source = track.id.startsWith('sc:')
    ? 'https://w.soundcloud.com/player/?auto_play=true&url=' +
      encodeURIComponent('https://soundcloud.com/' + track.id.slice(3))
    : 'https://www.youtube.com/embed/' +
      track.id +
      '?autoplay=1&playsinline=1&start=' +
      start;
  return (
    <iframe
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
  joinId
}: {
  channelId: number;
  session?: TSession;
  failed: boolean;
  refresh: () => Promise<void>;
  joinId: string | null;
}) => {
  const { t } = useTranslation('sidebar');
  const me = useOwnUserId();
  const room = useChannelById(channelId);
  const [listeningId, setListeningId] = useState(joinId);
  const listening = !!session?.sessionId && session.sessionId === listeningId;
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
        if (started) setListeningId(started);
        else toast.success(t('musicQueued'));
        reset('');
      }
      await refresh();
    } catch {
      toast.error(t('musicActionError'));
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
            <Button
              size="sm"
              onClick={() =>
                setListeningId(listening ? null : session.sessionId)
              }
            >
              {listening ? t('musicLeave') : t('musicListen')}
            </Button>
          </div>
          {listening && (
            <Player
              key={current.token}
              track={current}
              offset={current.seconds ? session.offset : 0}
            />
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

const RoomLauncher = ({ channelId }: { channelId: number }) => {
  const { t } = useTranslation('sidebar');
  const [open, setOpen] = useState(false);
  const [joinId, setJoinId] = useState<string | null>(null);
  const [session, setSession] = useState<TSession>();
  const [failed, setFailed] = useState(false);
  const sequence = useRef(0);
  const current = session?.entries[0];
  const refresh = useCallback(async () => {
    if (!channelId) return;
    const request = ++sequence.current;
    try {
      const client = getTRPCClient();
      const data = await client.voice.music.query({ channelId });
      if (sequence.current !== request) return;
      setSession(data);

      setFailed(false);
    } catch {
      if (sequence.current === request) {
        setFailed(true);
        setSession(undefined);
      }
    }
  }, [channelId]);
  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, open ? 4000 : 15000);
    return () => {
      clearInterval(timer);
    };
  }, [refresh, open]);

  const close = () => {
    setJoinId(null);
    setOpen(false);
  };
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
      {current && session && (
        <button
          type="button"
          className="flex w-full items-center gap-2 rounded-lg bg-muted px-2 py-2 text-xs hover:bg-accent"
          onClick={() => {
            setJoinId(session.sessionId);
            setOpen(true);
          }}
        >
          <Play className="size-3 shrink-0 text-emerald-400" />
          <span className="flex-1 truncate text-left" title={current.title}>
            {current.title}
          </span>
          <span className="text-emerald-400">{t('musicListen')}</span>
        </button>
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
              joinId={joinId}
            />
          ) : (
            <p>{t('musicJoin')}</p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};

export const MusicButton = () => {
  const voice = useCurrentVoiceChannelId();
  return <RoomLauncher key={voice ?? 0} channelId={voice ?? 0} />;
};

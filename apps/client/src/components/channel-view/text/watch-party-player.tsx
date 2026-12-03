import { useUserById } from '@/features/server/users/hooks';
import { getRenderedUsername } from '@/helpers/get-rendered-username';
import { IconButton, Tooltip } from '@sharkord/ui';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  GripHorizontal,
  Loader2,
  Pin,
  PinOff,
  ShieldCheck,
  Square,
  Tv,
  X
} from 'lucide-react';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import type {
  TWatchPartyProvider,
  TWatchPartySession
} from './watch-party-parser';

type TWatchPartyPlayerProps = {
  session: TWatchPartySession;
  onDismiss: () => void;
  onStopForAll?: () => void;
  variant?: 'banner' | 'card';
  isPinned?: boolean;
  onTogglePin?: () => void;
};

type TResolvedStream = {
  streamUrl: string;
  isHls: boolean;
  title?: string;
};

const MIN_HEIGHT_PX = 180;
const DEFAULT_HEIGHT_PX = 320;
const STREAM_CACHE_TTL_MS = 4 * 60 * 1000;
const resolvedCache = new Map<
  string,
  { stream: TResolvedStream; expiresAt: number }
>();
const playbackTimeCache = new Map<string, number>();
const SIZE_PRESETS = [
  { label: 'P', height: 220, title: 'Tamanho pequeno' },
  { label: 'M', height: 360, title: 'Tamanho médio' },
  { label: 'G', height: 540, title: 'Tamanho grande' }
] as const;

const PROVIDER_META: Record<
  TWatchPartyProvider,
  { name: string; badgeClass: string }
> = {
  youtube: {
    name: 'YouTube',
    badgeClass: 'bg-red-500/15 text-red-400 border-red-500/30'
  },
  twitch: {
    name: 'Twitch',
    badgeClass: 'bg-purple-500/15 text-purple-400 border-purple-500/30'
  },
  kick: {
    name: 'Kick',
    badgeClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
  }
};

const clampHeight = (h: number) => {
  const max =
    typeof window !== 'undefined' ? Math.round(window.innerHeight * 0.78) : 720;
  return Math.max(MIN_HEIGHT_PX, Math.min(max, h));
};

const WatchPartyPlayer = memo(
  ({
    session,
    onDismiss,
    onStopForAll,
    variant = 'banner',
    isPinned = false,
    onTogglePin
  }: TWatchPartyPlayerProps) => {
    const [collapsed, setCollapsed] = useState(false);
    const [heightPx, setHeightPx] = useState(DEFAULT_HEIGHT_PX);
    const [isDragging, setIsDragging] = useState(false);
    const [resolving, setResolving] = useState(true);
    const [resolved, setResolved] = useState<TResolvedStream | null>(null);
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const dragStartRef = useRef<{ y: number; height: number } | null>(null);

    const starter = useUserById(session.userId);
    const starterName = starter ? getRenderedUsername(starter) : undefined;
    const providerMeta = PROVIDER_META[session.provider];
    const isCard = variant === 'card';

    useEffect(() => {
      const cached = resolvedCache.get(session.originalUrl);
      if (cached && cached.expiresAt > Date.now()) {
        setResolved(cached.stream);
        setResolving(false);
        return;
      }

      const controller = new AbortController();
      setResolving(true);
      setResolved(null);

      fetch(
        `/api/watch-party/resolve?url=${encodeURIComponent(session.originalUrl)}`,
        { signal: controller.signal }
      )
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (controller.signal.aborted) return;
          if (data && data.ok && typeof data.streamUrl === 'string') {
            const stream: TResolvedStream = {
              streamUrl: data.streamUrl,
              isHls: Boolean(data.isHls),
              title: typeof data.title === 'string' ? data.title : undefined
            };
            resolvedCache.set(session.originalUrl, {
              stream,
              expiresAt: Date.now() + STREAM_CACHE_TTL_MS
            });
            setResolved(stream);
          } else {
            setResolved(null);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setResolved(null);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setResolving(false);
          }
        });

      return () => controller.abort();
    }, [session.originalUrl]);

    useEffect(() => {
      const video = videoRef.current;
      if (!video || !resolved) return;

      const handleLoadedMetadata = () => {
        const savedTime = playbackTimeCache.get(session.originalUrl);
        if (
          typeof savedTime === 'number' &&
          savedTime > 0 &&
          Number.isFinite(video.duration) &&
          savedTime < video.duration
        ) {
          video.currentTime = savedTime;
        }
      };

      const handleTimeUpdate = () => {
        if (video.currentTime > 0 && Number.isFinite(video.duration)) {
          playbackTimeCache.set(session.originalUrl, video.currentTime);
        }
      };

      video.addEventListener('loadedmetadata', handleLoadedMetadata);
      video.addEventListener('timeupdate', handleTimeUpdate);
      video.src = resolved.streamUrl;

      return () => {
        if (video.currentTime > 0 && Number.isFinite(video.duration)) {
          playbackTimeCache.set(session.originalUrl, video.currentTime);
        }
        video.removeEventListener('loadedmetadata', handleLoadedMetadata);
        video.removeEventListener('timeupdate', handleTimeUpdate);
        video.removeAttribute('src');
        video.load();
      };
    }, [resolved, session.originalUrl]);

    useEffect(() => {
      if (!isDragging) return;

      const handlePointerMove = (e: PointerEvent) => {
        if (!dragStartRef.current) return;
        const delta = e.clientY - dragStartRef.current.y;
        setHeightPx(clampHeight(dragStartRef.current.height + delta));
      };

      const handlePointerUp = () => {
        dragStartRef.current = null;
        setIsDragging(false);
      };

      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp);
      return () => {
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerup', handlePointerUp);
      };
    }, [isDragging]);

    const handleResizePointerDown = useCallback(
      (e: React.PointerEvent) => {
        e.preventDefault();
        dragStartRef.current = { y: e.clientY, height: heightPx };
        setIsDragging(true);
      },
      [heightPx]
    );

    const toggleCollapsed = useCallback(() => {
      setCollapsed((prev) => !prev);
    }, []);

    const handleOpenExternal = useCallback(() => {
      window.open(session.originalUrl, '_blank', 'noopener,noreferrer');
    }, [session.originalUrl]);

    const handleVideoError = useCallback(() => {
      setResolved(null);
    }, []);

    const mediaContent = resolving ? (
      <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="size-5 animate-spin text-primary" />
        <span>Carregando stream sem anúncios...</span>
      </div>
    ) : resolved ? (
      <video
        ref={videoRef}
        controls
        autoPlay
        playsInline
        onError={handleVideoError}
        className={`w-full h-full bg-black ${isDragging ? 'pointer-events-none' : ''}`}
      />
    ) : (
      <iframe
        key={session.embedUrl}
        src={session.embedUrl}
        title={`Watch Party: ${session.label}`}
        className={`w-full h-full border-0 ${isDragging ? 'pointer-events-none' : ''}`}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        allowFullScreen
      />
    );

    const headerBar = (
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-border/60 bg-card/95 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Tv className="size-4 text-primary shrink-0" />
          <span className="text-xs font-semibold tracking-tight shrink-0">
            Watch Party
          </span>
          <span
            className={`text-[10px] font-medium px-1.5 py-0.5 rounded border shrink-0 ${providerMeta.badgeClass}`}
          >
            {providerMeta.name}
          </span>
          {resolved && (
            <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded border bg-emerald-500/15 text-emerald-400 border-emerald-500/30 shrink-0">
              <ShieldCheck className="size-3" />
              Ad-Free
            </span>
          )}
          <span className="text-xs text-muted-foreground truncate">
            {resolved?.title || session.label}
            {starterName ? ` · started by ${starterName}` : ''}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {!isCard && !collapsed && (
            <div className="hidden sm:flex items-center gap-0.5 mr-1">
              {SIZE_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  title={preset.title}
                  onClick={() => setHeightPx(clampHeight(preset.height))}
                  className={`px-1.5 py-0.5 text-[10px] font-semibold rounded border transition-colors ${
                    Math.abs(heightPx - preset.height) < 25
                      ? 'bg-primary/20 text-primary border-primary/40'
                      : 'bg-secondary/50 text-muted-foreground border-border/60 hover:text-foreground'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}

          {isCard && onTogglePin && (
            <Tooltip
              content={isPinned ? 'Desafixar da grade' : 'Fixar na grade'}
            >
              <IconButton
                icon={isPinned ? PinOff : Pin}
                size="xs"
                variant="ghost"
                onClick={onTogglePin}
              />
            </Tooltip>
          )}

          {!isCard && (
            <Tooltip content={collapsed ? 'Expand player' : 'Minimize player'}>
              <IconButton
                icon={collapsed ? ChevronDown : ChevronUp}
                size="xs"
                variant="ghost"
                onClick={toggleCollapsed}
              />
            </Tooltip>
          )}

          <Tooltip content="Open in browser">
            <IconButton
              icon={ExternalLink}
              size="xs"
              variant="ghost"
              onClick={handleOpenExternal}
            />
          </Tooltip>

          {onStopForAll && (
            <Tooltip content="Stop Watch Party for everyone (!stop)">
              <IconButton
                icon={Square}
                size="xs"
                variant="ghost"
                onClick={onStopForAll}
              />
            </Tooltip>
          )}

          <Tooltip content="Close player">
            <IconButton
              icon={X}
              size="xs"
              variant="ghost"
              onClick={onDismiss}
            />
          </Tooltip>
        </div>
      </div>
    );

    if (isCard) {
      return (
        <div className="relative flex flex-col size-full rounded-lg overflow-hidden border border-border bg-black">
          {headerBar}
          <div className="flex-1 min-h-0 w-full bg-black relative">
            {mediaContent}
          </div>
        </div>
      );
    }

    return (
      <div className="border-b border-border bg-card/95 backdrop-blur-sm shrink-0">
        {headerBar}

        {!collapsed && (
          <>
            <div className="w-full bg-black flex items-center justify-center">
              <div
                className="w-full max-w-5xl relative"
                style={{ height: `${heightPx}px` }}
              >
                {mediaContent}
              </div>
            </div>
            <div
              onPointerDown={handleResizePointerDown}
              title="Arraste para redimensionar"
              className="h-2.5 w-full flex items-center justify-center cursor-ns-resize bg-card/80 hover:bg-primary/15 border-t border-border/50 transition-colors select-none"
            >
              <GripHorizontal className="size-3.5 text-muted-foreground/70" />
            </div>
          </>
        )}
      </div>
    );
  }
);

export { WatchPartyPlayer };

import {
  useCurrentVoiceChannelId,
  useSelectedChannelId
} from '@/features/server/channels/hooks';
import { useConversationMessages } from '@/features/server/messages/hooks';
import { getTRPCClient } from '@/lib/trpc';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { getActiveWatchPartySession } from '../text/watch-party-parser';
import { WatchPartyPlayer } from '../text/watch-party-player';

type TSlotRect = {
  top: number;
  left: number;
  width: number;
  height: number;
};

const WatchPartyPiP = memo(() => {
  const currentVoiceChannelId = useCurrentVoiceChannelId();
  const selectedChannelId = useSelectedChannelId();
  const { messages } = useConversationMessages(currentVoiceChannelId ?? 0);
  const [dismissedId, setDismissedId] = useState<number | null>(null);
  const [slotRect, setSlotRect] = useState<TSlotRect | null>(null);

  const session = useMemo(
    () =>
      currentVoiceChannelId ? getActiveWatchPartySession(messages) : undefined,
    [currentVoiceChannelId, messages]
  );

  useEffect(() => {
    setDismissedId(null);
  }, [session?.messageId]);

  const isActive = Boolean(
    currentVoiceChannelId && session && session.messageId !== dismissedId
  );

  useEffect(() => {
    if (!isActive) {
      setSlotRect(null);
      return;
    }

    let rafId = 0;
    const syncRect = () => {
      const el = document.querySelector<HTMLElement>(
        '[data-revo-wp-slot="true"]'
      );
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.width > 10 && r.height > 10) {
          setSlotRect((prev) =>
            prev &&
            Math.abs(prev.top - r.top) < 1 &&
            Math.abs(prev.left - r.left) < 1 &&
            Math.abs(prev.width - r.width) < 1 &&
            Math.abs(prev.height - r.height) < 1
              ? prev
              : { top: r.top, left: r.left, width: r.width, height: r.height }
          );
        } else {
          setSlotRect(null);
        }
      } else {
        setSlotRect(null);
      }
      rafId = requestAnimationFrame(syncRect);
    };

    rafId = requestAnimationFrame(syncRect);
    return () => cancelAnimationFrame(rafId);
  }, [isActive, selectedChannelId]);

  const handleStopForAll = useCallback(() => {
    if (!currentVoiceChannelId) return;
    getTRPCClient().messages.send.mutate({
      channelId: currentVoiceChannelId,
      content: '<p>!stop</p>',
      files: []
    });
  }, [currentVoiceChannelId]);

  const handleTogglePin = useCallback(() => {
    window.dispatchEvent(new CustomEvent('revo:wp-toggle-pin'));
  }, []);

  if (!isActive || !session) {
    return null;
  }

  const isDockedInVoiceGrid =
    selectedChannelId === currentVoiceChannelId && slotRect !== null;

  const style: React.CSSProperties = isDockedInVoiceGrid
    ? {
        position: 'fixed',
        top: slotRect.top,
        left: slotRect.left,
        width: slotRect.width,
        height: slotRect.height,
        zIndex: 20
      }
    : {
        position: 'fixed',
        bottom: 16,
        right: 16,
        width: 360,
        height: 220,
        zIndex: 40
      };

  return (
    <div
      style={style}
      className="rounded-xl shadow-2xl border border-border overflow-hidden bg-black transition-all duration-150"
    >
      <WatchPartyPlayer
        variant="card"
        session={session}
        onTogglePin={isDockedInVoiceGrid ? handleTogglePin : undefined}
        onDismiss={() => setDismissedId(session.messageId)}
        onStopForAll={handleStopForAll}
      />
    </div>
  );
});

export { WatchPartyPiP };

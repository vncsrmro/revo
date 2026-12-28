import { useVoiceUsersByChannelId } from '@/features/server/hooks';
import { useConversationMessages } from '@/features/server/messages/hooks';
import { useOwnUserId } from '@/features/server/users/hooks';
import {
  useHideNonVideoParticipants,
  useHideOwnScreenShare,
  useVoice,
  useVoiceChannelExternalStreamsList
} from '@/features/server/voice/hooks';
import { StreamKind } from '@sharkord/shared';
import { Headphones } from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getActiveWatchPartySession } from '../text/watch-party-parser';
import { ControlsBar } from './controls-bar';
import { ExternalStreamCard } from './external-stream-card';
import {
  PinnedCardType,
  usePinCardController,
  type TPinnedCard
} from './hooks/use-pin-card-controller';
import { ScreenShareCard } from './screen-share-card';
import { VoiceGrid } from './voice-grid';
import { VoiceHeader } from './voice-header';
import { VoiceUserCard } from './voice-user-card';

type TChannelProps = {
  channelId: number;
};

const WATCH_PARTY_CARD_ID = 'watch-party-card';

const VoiceChannel = memo(({ channelId }: TChannelProps) => {
  const voiceUsers = useVoiceUsersByChannelId(channelId);
  const externalStreams = useVoiceChannelExternalStreamsList(channelId);
  const { messages } = useConversationMessages(channelId);
  const [dismissedWatchPartyId, setDismissedWatchPartyId] = useState<
    number | null
  >(null);
  const watchPartySession = useMemo(
    () => getActiveWatchPartySession(messages),
    [messages]
  );

  useEffect(() => {
    setDismissedWatchPartyId(null);
  }, [watchPartySession?.messageId]);

  const showWatchPartyCard =
    Boolean(watchPartySession) &&
    watchPartySession?.messageId !== dismissedWatchPartyId;
  const {
    pinnedCards,
    pinCard: rawPinCard,
    unpinCard: rawUnpinCard,
    isPinned
  } = usePinCardController();
  const manuallyUnpinnedRef = useRef<Set<string>>(new Set());

  const pinCard = useCallback(
    (card: TPinnedCard) => {
      manuallyUnpinnedRef.current.delete(card.id);
      rawPinCard(card);
    },
    [rawPinCard]
  );

  const unpinCard = useCallback(
    (cardId?: string) => {
      if (typeof cardId === 'string') {
        manuallyUnpinnedRef.current.add(cardId);
      } else {
        pinnedCards.forEach((card) => manuallyUnpinnedRef.current.add(card.id));
      }
      rawUnpinCard(cardId);
    },
    [rawUnpinCard, pinnedCards]
  );

  useEffect(() => {
    const onTogglePin = () => {
      if (!watchPartySession) return;
      if (isPinned(WATCH_PARTY_CARD_ID)) {
        unpinCard(WATCH_PARTY_CARD_ID);
      } else {
        pinCard({
          id: WATCH_PARTY_CARD_ID,
          type: PinnedCardType.EXTERNAL_STREAM,
          userId: watchPartySession.userId ?? 0
        });
      }
    };
    window.addEventListener('revo:wp-toggle-pin', onTogglePin);
    return () => window.removeEventListener('revo:wp-toggle-pin', onTogglePin);
  }, [watchPartySession, isPinned, pinCard, unpinCard]);

  const hideNonVideoParticipants = useHideNonVideoParticipants();
  const hideOwnScreenShare = useHideOwnScreenShare();
  const ownUserId = useOwnUserId();
  const { remoteUserStreams, isStreamPaused } = useVoice();
  const showScreen = useCallback(
    (id: number) =>
      id === ownUserId
        ? !hideOwnScreenShare
        : !!remoteUserStreams[id]?.screen &&
          !isStreamPaused(id, StreamKind.SCREEN),
    [ownUserId, hideOwnScreenShare, remoteUserStreams, isStreamPaused]
  );
  const isAnyCardPinned = pinnedCards.length > 0;

  useEffect(() => {
    const activeScreenShareIds = new Set<string>();

    voiceUsers.forEach((voiceUser) => {
      if (voiceUser.state.sharingScreen && showScreen(voiceUser.id)) {
        const cardId = `screen-share-${voiceUser.id}`;
        activeScreenShareIds.add(cardId);

        if (!isPinned(cardId) && !manuallyUnpinnedRef.current.has(cardId)) {
          rawPinCard({
            id: cardId,
            type: PinnedCardType.SCREEN_SHARE,
            userId: voiceUser.id
          });
        }
      }
    });

    if (showWatchPartyCard && watchPartySession) {
      activeScreenShareIds.add(WATCH_PARTY_CARD_ID);
      if (
        !isPinned(WATCH_PARTY_CARD_ID) &&
        !manuallyUnpinnedRef.current.has(WATCH_PARTY_CARD_ID)
      ) {
        rawPinCard({
          id: WATCH_PARTY_CARD_ID,
          type: PinnedCardType.EXTERNAL_STREAM,
          userId: watchPartySession.userId ?? 0
        });
      }
    }

    for (const id of Array.from(manuallyUnpinnedRef.current)) {
      if (!activeScreenShareIds.has(id)) {
        manuallyUnpinnedRef.current.delete(id);
      }
    }

    pinnedCards.forEach((card) => {
      if (
        card.type === PinnedCardType.SCREEN_SHARE &&
        !activeScreenShareIds.has(card.id)
      ) {
        rawUnpinCard(card.id);
      }
    });
  }, [
    voiceUsers,
    showWatchPartyCard,
    watchPartySession,
    showScreen,
    isPinned,
    pinnedCards,
    rawPinCard,
    rawUnpinCard
  ]);

  const cards = useMemo(() => {
    const cards: React.ReactNode[] = [];

    // Check if there are any video streams at all
    const hasAnyVideoStreams =
      showWatchPartyCard ||
      voiceUsers.some(
        (user) =>
          user.state.webcamEnabled ||
          (user.state.sharingScreen && showScreen(user.id))
      ) ||
      externalStreams.some((stream) => stream.tracks.video);

    // Only apply the filter if there are some video streams
    const shouldFilterNonVideo = hideNonVideoParticipants && hasAnyVideoStreams;

    voiceUsers.forEach((voiceUser) => {
      const userCardId = `user-${voiceUser.id}`;
      const hasVideo = voiceUser.state.webcamEnabled;

      // Only show user card if not filtering, or if they have video
      if (
        !shouldFilterNonVideo ||
        hasVideo ||
        (voiceUser.state.sharingScreen &&
          voiceUser.id !== ownUserId &&
          !showScreen(voiceUser.id))
      ) {
        cards.push(
          <VoiceUserCard
            key={userCardId}
            userId={voiceUser.id}
            channelId={channelId}
            isPinned={isPinned(userCardId)}
            isAnyCardPinned={isAnyCardPinned}
            cardId={userCardId}
            onPin={pinCard}
            onUnpin={unpinCard}
            voiceUser={voiceUser}
          />
        );
      }

      if (voiceUser.state.sharingScreen && showScreen(voiceUser.id)) {
        const screenShareCardId = `screen-share-${voiceUser.id}`;

        cards.push(
          <ScreenShareCard
            key={screenShareCardId}
            userId={voiceUser.id}
            isPinned={isPinned(screenShareCardId)}
            isAnyCardPinned={isAnyCardPinned}
            cardId={screenShareCardId}
            onPin={pinCard}
            onUnpin={unpinCard}
            showPinControls
          />
        );
      }
    });

    externalStreams.forEach((stream) => {
      const externalStreamCardId = `external-stream-${stream.streamId}`;
      const hasVideo = stream.tracks.video;

      // Only show external stream card if not filtering, or if it has video
      if (!shouldFilterNonVideo || hasVideo) {
        cards.push(
          <ExternalStreamCard
            key={externalStreamCardId}
            streamId={stream.streamId}
            stream={stream}
            isPinned={isPinned(externalStreamCardId)}
            isAnyCardPinned={isAnyCardPinned}
            cardId={externalStreamCardId}
            onPin={pinCard}
            onUnpin={unpinCard}
            showPinControls
          />
        );
      }
    });

    if (showWatchPartyCard && watchPartySession) {
      cards.push(
        <div
          key={WATCH_PARTY_CARD_ID}
          data-revo-wp-slot="true"
          className="size-full rounded-lg bg-black/90 border border-border"
        />
      );
    }

    return cards;
  }, [
    showWatchPartyCard,
    watchPartySession,
    voiceUsers,
    externalStreams,
    channelId,
    isPinned,
    pinCard,
    unpinCard,
    hideNonVideoParticipants,
    showScreen,
    ownUserId,
    isAnyCardPinned
  ]);

  return (
    <div className="revo-voice-stage flex flex-col size-full min-h-0 relative bg-background overflow-hidden group/voice-stage">
      <VoiceHeader channelId={channelId} />
      {cards.length > 0 ? (
        <VoiceGrid
          onReturnToGrid={() => unpinCard()}
          pinnedCardIds={pinnedCards.map((c) => c.id)}
        >
          {cards}
        </VoiceGrid>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="grid size-16 place-items-center rounded-2xl border border-[var(--revo-line-strong)] bg-card text-[var(--revo-accent-soft)]">
            <Headphones className="size-7" />
          </div>
          <h2 className="text-2xl">O squad começa aqui</h2>
          <p className="max-w-sm text-sm text-muted-foreground">
            Os participantes e as transmissões deste canal aparecem aqui quando
            a chamada começa.
          </p>
        </div>
      )}
      <ControlsBar channelId={channelId} />
    </div>
  );
});

export { VoiceChannel };

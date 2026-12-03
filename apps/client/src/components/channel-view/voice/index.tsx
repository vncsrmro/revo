import { useVoiceUsersByChannelId } from '@/features/server/hooks';
import { useConversationMessages } from '@/features/server/messages/hooks';
import { useOwnUserId } from '@/features/server/users/hooks';
import {
  useHideNonVideoParticipants,
  useHideOwnScreenShare,
  useVoiceChannelExternalStreamsList
} from '@/features/server/voice/hooks';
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
      }
      rawUnpinCard(cardId);
    },
    [rawUnpinCard]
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
  const isAnyCardPinned = pinnedCards.length > 0;

  useEffect(() => {
    const activeScreenShareIds = new Set<string>();

    voiceUsers.forEach((voiceUser) => {
      const shouldHideOwn = hideOwnScreenShare && voiceUser.id === ownUserId;
      if (voiceUser.state.sharingScreen && !shouldHideOwn) {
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
    hideOwnScreenShare,
    ownUserId,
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
        (user) => user.state.webcamEnabled || user.state.sharingScreen
      ) ||
      externalStreams.some((stream) => stream.tracks.video);

    // Only apply the filter if there are some video streams
    const shouldFilterNonVideo = hideNonVideoParticipants && hasAnyVideoStreams;

    voiceUsers.forEach((voiceUser) => {
      const userCardId = `user-${voiceUser.id}`;
      const hasVideo = voiceUser.state.webcamEnabled;

      // Only show user card if not filtering, or if they have video
      if (!shouldFilterNonVideo || hasVideo) {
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

      // Screen shares always have video, so always show them
      const shouldHideOwnScreenShare =
        hideOwnScreenShare && voiceUser.id === ownUserId;
      if (voiceUser.state.sharingScreen && !shouldHideOwnScreenShare) {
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
    hideOwnScreenShare,
    ownUserId,
    isAnyCardPinned
  ]);

  if (voiceUsers.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <p className="text-muted-foreground text-lg mb-2">
            No one in the voice channel
          </p>
          <p className="text-muted-foreground text-sm">
            Join the voice channel to start a meeting
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col size-full relative bg-background overflow-hidden group/voice-stage">
      <VoiceGrid pinnedCardIds={pinnedCards.map((c) => c.id)}>
        {cards}
      </VoiceGrid>
      <ControlsBar channelId={channelId} />
    </div>
  );
});

export { VoiceChannel };

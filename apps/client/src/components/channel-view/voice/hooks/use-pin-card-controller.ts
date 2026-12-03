import { setPinnedCard } from '@/features/server/voice/actions';
import { useCallback, useState } from 'react';

enum PinnedCardType {
  USER = 'user',
  SCREEN_SHARE = 'screen-share',
  EXTERNAL_STREAM = 'external-stream'
}

type TPinnedCard = {
  id: string;
  type: PinnedCardType;
  userId: number;
};

const usePinCardController = () => {
  const [pinnedCards, setPinnedCards] = useState<TPinnedCard[]>([]);

  const pinCard = useCallback((card: TPinnedCard) => {
    setPinnedCards((prev) => {
      if (prev.some((c) => c.id === card.id)) return prev;
      return [...prev, card];
    });
    setPinnedCard(card);
  }, []);

  const unpinCard = useCallback((cardId?: string) => {
    setPinnedCards((prev) => {
      const next =
        typeof cardId === 'string' ? prev.filter((c) => c.id !== cardId) : [];
      setPinnedCard(next[0]);
      return next;
    });
  }, []);

  const isPinned = useCallback(
    (cardId: string) => {
      return pinnedCards.some((c) => c.id === cardId);
    },
    [pinnedCards]
  );

  return {
    pinnedCard: pinnedCards[0],
    pinnedCards,
    pinCard,
    unpinCard,
    isPinned
  };
};

export { PinnedCardType, usePinCardController };
export type { TPinnedCard };

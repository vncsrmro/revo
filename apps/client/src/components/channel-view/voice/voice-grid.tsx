import { cn } from '@/lib/utils';
import { Tooltip } from '@sharkord/ui';
import { ChevronDown, LayoutGrid, Users } from 'lucide-react';
import {
  isValidElement,
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react';
import { useTranslation } from 'react-i18next';
import { TheaterContext } from './theater-context';

type TVoiceGridProps = {
  children: ReactNode[];
  onReturnToGrid: () => void;
  pinnedCardIds?: string[];
  className?: string;
};

const OPTIMAL_CELL_ASPECT_RATIO = 1.5;

const VoiceGrid = memo(
  ({
    children,
    onReturnToGrid,
    pinnedCardIds = [],
    className
  }: TVoiceGridProps) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const [containerSize, setContainerSize] = useState<{
      width: number;
      height: number;
    } | null>(null);
    const [hideParticipants, setHideParticipants] = useState(false);
    const { t } = useTranslation('common');
    const [theaterId, setTheaterId] = useState<string>();
    const theaterOpen =
      !!theaterId &&
      children.some((card) => isValidElement(card) && card.key === theaterId);
    useEffect(() => {
      if (!theaterOpen) {
        setTheaterId(undefined);
        return;
      }
      const onKey = (event: KeyboardEvent) => {
        if (
          event.key === 'Escape' &&
          !event.defaultPrevented &&
          !document.fullscreenElement &&
          !document.querySelector(
            '[role="dialog"][data-state="open"],[role="menu"][data-state="open"]'
          )
        )
          setTheaterId(undefined);
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }, [theaterOpen]);
    const renderCard = (card: ReactNode) => {
      if (!isValidElement(card) || typeof card.key !== 'string') return card;
      const id = card.key;
      const active = theaterOpen && id === theaterId;
      return (
        <TheaterContext.Provider
          value={{
            active,
            toggle: () => setTheaterId(active ? undefined : id)
          }}
        >
          {card}
        </TheaterContext.Provider>
      );
    };
    const cellClass = (card: ReactNode) => {
      if (!theaterOpen) return '';
      if (isValidElement(card) && card.key === theaterId)
        return 'revo-theater-screen';
      return 'hidden';
    };
    const hasPins = children.some(
      (child) =>
        isValidElement(child) &&
        typeof child.key === 'string' &&
        pinnedCardIds.includes(child.key)
    );

    const handleToggleParticipants = useCallback(() => {
      setHideParticipants((hidden) => !hidden);
    }, []);

    useLayoutEffect(() => {
      const element = containerRef.current;
      if (!element) return;

      const updateSize = () => {
        const rect = element.getBoundingClientRect();
        setContainerSize({ width: rect.width, height: rect.height });
      };

      updateSize();

      const resizeObserver = new ResizeObserver(updateSize);
      resizeObserver.observe(element);

      return () => resizeObserver.disconnect();
    }, [hasPins]);

    const calculateOptimalGrid = (
      totalCards: number,
      containerWidth: number,
      containerHeight: number
    ) => {
      if (totalCards <= 1 || containerWidth <= 0 || containerHeight <= 0) {
        return { cols: 1 };
      }

      const maxCols = totalCards;

      let bestCols = 1;
      let bestScore = Infinity;

      for (let cols = 1; cols <= maxCols; cols++) {
        const rows = Math.ceil(totalCards / cols);
        const cellWidth = containerWidth / cols;
        const cellHeight = containerHeight / rows;
        const cellAspectRatio = cellWidth / cellHeight;

        const score = Math.abs(cellAspectRatio - OPTIMAL_CELL_ASPECT_RATIO);
        if (score < bestScore) {
          bestScore = score;
          bestCols = cols;
        }
      }

      return { cols: bestCols };
    };

    const gridCols = useMemo(() => {
      const childArray = Array.isArray(children) ? children : [children];
      const totalCards = childArray.length;

      if (!containerSize) {
        return 1;
      }

      const { cols } = calculateOptimalGrid(
        totalCards,
        containerSize.width,
        containerSize.height
      );

      return cols;
    }, [children, containerSize]);

    const { pinnedCards, regularCards } = useMemo(() => {
      const childArray = Array.isArray(children) ? children : [children];

      if (pinnedCardIds.length > 0) {
        const pinnedSet = new Set(pinnedCardIds);
        const pinned = childArray.filter(
          (child: ReactNode) =>
            isValidElement(child) &&
            typeof child.key === 'string' &&
            pinnedSet.has(child.key)
        );

        const regular = childArray.filter(
          (child: ReactNode) =>
            !isValidElement(child) ||
            typeof child.key !== 'string' ||
            !pinnedSet.has(child.key)
        );

        return { pinnedCards: pinned, regularCards: regular };
      }

      return { pinnedCards: [], regularCards: childArray };
    }, [children, pinnedCardIds]);

    if (pinnedCards.length > 0) {
      const pinnedGridClass =
        pinnedCards.length === 1
          ? 'grid-cols-1'
          : pinnedCards.length <= 4
            ? 'grid-cols-2'
            : 'grid-cols-3';

      return (
        <div
          data-theater={theaterOpen}
          className={cn(
            'revo-voice-grid flex flex-1 min-h-0 flex-col',
            className
          )}
        >
          <div className="flex-1 p-4 min-h-0 relative">
            <div
              className={cn(
                'grid size-full gap-3',
                pinnedGridClass,
                pinnedCards.length > 1 && 'place-items-center content-center'
              )}
            >
              {pinnedCards.map((card, index) => (
                <div
                  key={isValidElement(card) ? card.key : index}
                  className={cn(
                    cellClass(card),
                    'min-w-0',
                    pinnedCards.length === 1
                      ? 'min-h-0 size-full'
                      : 'w-full aspect-video max-h-full overflow-hidden rounded-lg'
                  )}
                >
                  {renderCard(card)}
                </div>
              ))}
            </div>
            <div className="revo-grid-actions flex gap-2 w-full justify-center absolute bottom-0 left-0 right-0 mb-5 pointer-events-none">
              <button
                type="button"
                onClick={onReturnToGrid}
                className="pointer-events-auto inline-flex items-center gap-1.5 rounded bg-black/75 px-3 py-2 text-xs font-medium text-white hover:bg-black/90"
              >
                <LayoutGrid className="size-3.5" />
                {t('returnToGrid')}
              </button>
              {regularCards.length > 0 && (
                <Tooltip content={t('toggleParticipants')}>
                  <button
                    className={cn(
                      'inline-flex items-center justify-center rounded px-3 py-2 gap-1',
                      'pointer-events-auto shadow-xl transition-all',
                      'bg-black/70 hover:bg-black/80',
                      'inline-flex'
                    )}
                    onClick={handleToggleParticipants}
                    aria-expanded={!hideParticipants}
                    aria-label={t('toggleParticipants')}
                  >
                    <Users className="size-3" />
                    <ChevronDown
                      className={cn(
                        'size-3 transition-transform duration-300 ease-in-out -mr-0.5',
                        hideParticipants && 'rotate-180'
                      )}
                    />
                  </button>
                </Tooltip>
              )}
            </div>
          </div>
          {regularCards.length > 0 && (
            <div
              className={cn(
                'revo-participant-strip flex shrink-0 justify-center-safe gap-2 overflow-x-auto overflow-y-hidden',
                'transition-all duration-300 ease-in-out',
                hideParticipants
                  ? 'max-h-0 p-0 mt-0 opacity-0'
                  : 'max-h-full px-3 pb-2 pt-0 opacity-100'
              )}
            >
              {regularCards.map((card, index) => (
                <div
                  key={isValidElement(card) ? card.key : index}
                  className={cn(cellClass(card), 'shrink-0 w-32 h-[68px]')}
                >
                  {renderCard(card)}
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    const rows = Math.ceil(regularCards.length / gridCols);
    const lastRowCount = regularCards.length % gridCols || gridCols;
    const lastRowOffset =
      lastRowCount < gridCols ? ((gridCols - lastRowCount) / 2) * 100 : 0;
    const lastRowStart = regularCards.length - lastRowCount;

    return (
      <div
        ref={containerRef}
        data-theater={theaterOpen}
        className={cn(
          'revo-voice-grid grid flex-1 min-h-0 gap-3 p-4',
          className
        )}
        style={{
          gridTemplateColumns: `repeat(${gridCols}, 1fr)`,
          gridTemplateRows: `repeat(${rows}, 1fr)`
        }}
      >
        {regularCards.map((card, index) => (
          <div
            key={isValidElement(card) ? card.key : index}
            className={cellClass(card)}
            style={
              !theaterOpen && lastRowOffset && index >= lastRowStart
                ? { transform: `translateX(${lastRowOffset}%)` }
                : undefined
            }
          >
            {renderCard(card)}
          </div>
        ))}
      </div>
    );
  }
);

export { VoiceGrid };

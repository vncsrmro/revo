import { cn } from '@/lib/utils';
import type { TIconButtonSize } from '@sharkord/ui';
import {
  GalleryVerticalEnd,
  PanelsTopLeft,
  RectangleHorizontal,
  Shrink
} from 'lucide-react';
import { memo, useContext } from 'react';
import { useTranslation } from 'react-i18next';
import { TheaterContext } from './theater-context';

type TPinButtonProps = {
  isPinned: boolean;
  handlePinToggle: () => void;
  size?: TIconButtonSize;
  theaterEnabled?: boolean;
};

const PinButton = memo(
  ({ isPinned, handlePinToggle, size, theaterEnabled }: TPinButtonProps) => {
    const { t } = useTranslation('common');
    const theater = useContext(TheaterContext);
    const compact = size === 'xs';
    const pinLabel = isPinned ? t('removeSpotlight') : t('spotlightVideo');
    const theaterLabel = theater?.active
      ? t('leaveTheater')
      : t('enterTheater');
    const PinIcon = isPinned ? PanelsTopLeft : GalleryVerticalEnd;
    const TheaterIcon = theater?.active ? Shrink : RectangleHorizontal;
    const button =
      'inline-flex shrink-0 items-center justify-center gap-1 rounded px-1.5 text-xs font-medium hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white';
    return (
      <>
        {!theater?.active && (
          <button
            type="button"
            title={pinLabel}
            aria-label={pinLabel}
            aria-pressed={isPinned}
            className={cn(
              button,
              compact ? 'h-5' : 'h-7',
              isPinned && 'bg-indigo-500/40 text-indigo-100'
            )}
            onClick={handlePinToggle}
            onDoubleClick={(event) => event.stopPropagation()}
          >
            <PinIcon className="size-4" />
            {!compact && <span className="revo-layout-label">{pinLabel}</span>}
          </button>
        )}
        {theaterEnabled && theater && (
          <button
            type="button"
            title={theaterLabel}
            aria-label={theaterLabel}
            aria-pressed={theater.active}
            className={cn(
              button,
              compact ? 'h-5' : 'h-7',
              'bg-white/10 text-white'
            )}
            onClick={theater.toggle}
            onDoubleClick={(event) => event.stopPropagation()}
          >
            <TheaterIcon className="size-4" />
            {(!compact || theater.active) && (
              <span className="revo-layout-label">{theaterLabel}</span>
            )}
          </button>
        )}
      </>
    );
  }
);
export { PinButton };

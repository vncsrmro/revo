import {
  useCurrentVoiceChannelId,
  useIsCurrentVoiceChannelSelected
} from '@/features/server/channels/hooks';
import { usePublicServerSettings } from '@/features/server/hooks';
import { useDesktopServerList } from '@/hooks/use-desktop-server-list';
import { cn } from '@/lib/utils';
import { PluginSlot } from '@sharkord/shared';
import { Button, Tooltip } from '@sharkord/ui';
import { PanelRight, PanelRightClose, Trophy } from 'lucide-react';
import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PickemModal } from '../pickem/pickem-modal';
import { PluginSlotRenderer } from '../plugin-slot-renderer';
import { RevoBrand } from '../revo-brand';
import { ServerSearch } from './server-search';
import { VoiceButtons } from './voice-buttons';

type TTopBarProps = {
  onToggleRightSidebar: () => void;
  isOpen: boolean;
};

const TopBar = memo(({ onToggleRightSidebar, isOpen }: TTopBarProps) => {
  const { t } = useTranslation('topbar');
  const isCurrentVoiceChannelSelected = useIsCurrentVoiceChannelSelected();
  const currentVoiceChannelId = useCurrentVoiceChannelId();
  const settings = usePublicServerSettings();
  const { isDesktop } = useDesktopServerList();
  const [pickemOpen, setPickemOpen] = useState(false);

  return (
    <div
      className={cn(
        'revo-topbar h-12 w-full grid-cols-[1fr_minmax(320px,1.4fr)_1fr] items-center border-b border-border bg-card px-4 transition-all duration-300 ease-in-out gap-2',
        isDesktop ? 'grid' : 'hidden lg:grid'
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        <RevoBrand />
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setPickemOpen(true)}
          className="h-7 px-2.5 gap-1.5 text-amber-400 hover:text-amber-300 hover:bg-amber-500/10"
        >
          <Trophy className="w-3.5 h-3.5" />
          <span className="text-xs font-semibold">Pick&apos;Em</span>
        </Button>
      </div>
      <PickemModal open={pickemOpen} onClose={() => setPickemOpen(false)} />

      <div className="flex items-center justify-center">
        {settings?.enableSearch && <ServerSearch />}
      </div>

      <div className="flex min-w-0 items-center justify-end gap-2">
        <PluginSlotRenderer slotId={PluginSlot.TOPBAR_RIGHT} />
        {isCurrentVoiceChannelSelected && currentVoiceChannelId && (
          <VoiceButtons currentVoiceChannelId={currentVoiceChannelId} />
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={onToggleRightSidebar}
          className="h-7 px-2 transition-all duration-200 ease-in-out"
        >
          {isOpen ? (
            <Tooltip content={t('closeMembersSidebar')}>
              <div>
                <PanelRightClose className="w-4 h-4 transition-transform duration-200 ease-in-out" />
              </div>
            </Tooltip>
          ) : (
            <Tooltip content={t('openMembersSidebar')}>
              <div>
                <PanelRight className="w-4 h-4 transition-transform duration-200 ease-in-out" />
              </div>
            </Tooltip>
          )}
        </Button>
      </div>
    </div>
  );
});

export { TopBar };

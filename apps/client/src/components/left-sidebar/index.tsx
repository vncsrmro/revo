import { ResizableSidebar } from '@/components/resizable-sidebar';
import { setSelectedChannelId } from '@/features/server/channels/actions';
import {
  useDmsOpen,
  usePublicServerSettings,
  useServerName
} from '@/features/server/hooks';
import { useThreadsOpen } from '@/features/server/threads/hooks';
import { LocalStorageKey } from '@/helpers/storage';
import { cn } from '@/lib/utils';
import { TestId } from '@sharkord/shared';
import { memo, useState } from 'react';
import { FuriaTribute } from '../furia-tribute';
import { FuriaMatch } from '../furia-tribute/furia-match';
import { Categories } from './categories';
import { DirectMessages } from './direct-messages';
import { DmButton } from './direct-messages/dm-button';
import { useFollowVoiceMove, useRestoreLastSelectedChannel } from './hooks';
import { IptvButton } from './iptv-button';
import { MusicButton } from './music-button';
import { MusicSlot } from './music-slot';
import { PluginButtons } from './plugin-buttons';
import { ServerDropdownMenu } from './server-dropdown';
import { Threads } from './threads';
import { ThreadsButton } from './threads/threads-button';
import { UserControl } from './user-control';
import { VoiceControl } from './voice-control';

const MIN_WIDTH = 200;
const MAX_WIDTH = 400;
const DEFAULT_WIDTH = 256; // Used only when no saved width exists.

type TLeftSidebarProps = {
  className?: string;
  inert?: boolean;
};

const LeftSidebar = memo(({ className, inert }: TLeftSidebarProps) => {
  const [musicSlot, setMusicSlot] = useState<HTMLDivElement | null>(null);
  const serverName = useServerName();
  const dmsOpen = useDmsOpen();
  const threadsOpen = useThreadsOpen();
  const publicSettings = usePublicServerSettings();

  useRestoreLastSelectedChannel();
  useFollowVoiceMove();

  let content = <Categories />;

  if (threadsOpen) {
    content = <Threads />;
  } else if (dmsOpen) {
    content = <DirectMessages />;
  }

  return (
    <ResizableSidebar
      id="revo-channels-drawer"
      inert={inert}
      storageKey={LocalStorageKey.LEFT_SIDEBAR_WIDTH}
      minWidth={MIN_WIDTH}
      maxWidth={MAX_WIDTH}
      defaultWidth={DEFAULT_WIDTH}
      edge="right"
      className={cn('revo-channels h-full', className)}
      data-testid={TestId.LEFT_SIDEBAR}
    >
      <div className="flex h-14 w-full shrink-0 items-center justify-between border-b border-border px-4">
        <button
          type="button"
          className="min-w-0 truncate text-left font-semibold text-foreground"
          title={serverName}
          onClick={() => setSelectedChannelId(undefined)}
          data-testid={TestId.LEFT_SIDEBAR_SERVER_NAME}
        >
          {serverName}
        </button>
        <div>
          <ServerDropdownMenu />
        </div>
      </div>
      <FuriaTribute />
      <FuriaMatch />
      <div className="space-y-0.5 border-b border-border px-2 py-2">
        {publicSettings?.directMessagesEnabled && <DmButton />}
        <ThreadsButton />
        <IptvButton />
        <MusicButton slot={musicSlot} />
      </div>
      <PluginButtons />
      <div className="flex-1 overflow-y-auto">
        <MusicSlot.Provider value={setMusicSlot}>{content}</MusicSlot.Provider>
      </div>
      <VoiceControl />
      <UserControl />
    </ResizableSidebar>
  );
});

export { LeftSidebar };

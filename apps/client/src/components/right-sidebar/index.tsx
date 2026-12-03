import { UserContextMenu } from '@/components/context-menus/user';
import { PluginSlotRenderer } from '@/components/plugin-slot-renderer';
import { ResizableSidebar } from '@/components/resizable-sidebar';
import { UserAvatar } from '@/components/user-avatar';
import { useUserRoleColor, useUsers } from '@/features/server/users/hooks';
import { LocalStorageKey } from '@/helpers/storage';
import { cn } from '@/lib/utils';
import {
  DELETED_USER_IDENTITY_AND_NAME,
  PluginSlot,
  TestId,
  UserStatus
} from '@sharkord/shared';
import { memo, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { UserPopover } from '../user-popover';

const MAX_USERS_TO_SHOW = 100;
const MIN_WIDTH = 180;
const MAX_WIDTH = 360;
const DEFAULT_WIDTH = 240; // w-60 = 240px

type TUserProps = {
  userId: number;
  name: string;
  banned: boolean;
};

const User = memo(({ userId, name, banned }: TUserProps) => {
  const pluginProps = useMemo(() => ({ userId }), [userId]);
  const roleColor = useUserRoleColor(userId);

  return (
    <UserPopover userId={userId}>
      <UserContextMenu userId={userId}>
        <div
          data-testid={TestId.MEMBER_ITEM}
          className="flex items-center gap-3 rounded px-2 py-1.5 hover:bg-accent select-none min-w-0"
        >
          <UserAvatar userId={userId} className="h-8 w-8 shrink-0" />
          <span
            className={cn(
              'text-sm text-foreground truncate',
              banned && 'line-through text-muted-foreground'
            )}
            style={roleColor && !banned ? { color: roleColor } : undefined}
          >
            {name}
          </span>

          <PluginSlotRenderer
            slotId={PluginSlot.MEMBER_LIST_ITEM}
            props={pluginProps}
          />
        </div>
      </UserContextMenu>
    </UserPopover>
  );
});

type TRightSidebarProps = {
  className?: string;
  isOpen?: boolean;
};

const RightSidebar = memo(
  ({ className, isOpen = true }: TRightSidebarProps) => {
    const { t } = useTranslation('sidebar');
    const users = useUsers();

    const { onlineUsers, offlineUsers, usersCount } = useMemo(() => {
      const filtered = users.filter(
        (user) => user.name !== DELETED_USER_IDENTITY_AND_NAME
      );
      const sliced = filtered.slice(0, MAX_USERS_TO_SHOW);

      return {
        onlineUsers: sliced.filter((u) => u.status !== UserStatus.OFFLINE),
        offlineUsers: sliced.filter((u) => u.status === UserStatus.OFFLINE),
        usersCount: filtered.length
      };
    }, [users]);

    const hasHiddenUsers = users.length > MAX_USERS_TO_SHOW;

    return (
      <ResizableSidebar
        storageKey={LocalStorageKey.RIGHT_SIDEBAR_WIDTH}
        minWidth={MIN_WIDTH}
        maxWidth={MAX_WIDTH}
        defaultWidth={DEFAULT_WIDTH}
        edge="left"
        isOpen={isOpen}
        className={cn('revo-members h-full', className)}
      >
        <div className="flex h-12 items-center border-b border-border px-4">
          <h3 className="text-sm font-semibold text-foreground">
            {t('membersHeader', { count: usersCount })}
          </h3>
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          <div className="space-y-3">
            {onlineUsers.length > 0 && (
              <div className="space-y-1">
                <div className="px-2 pt-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Online — {onlineUsers.length}
                </div>
                {onlineUsers.map((user) => (
                  <User
                    key={user.id}
                    userId={user.id}
                    name={user.name}
                    banned={user.banned}
                  />
                ))}
              </div>
            )}
            {offlineUsers.length > 0 && (
              <div className="space-y-1">
                <div className="px-2 pt-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Offline — {offlineUsers.length}
                </div>
                <div className="opacity-50 hover:opacity-85 transition-opacity space-y-1">
                  {offlineUsers.map((user) => (
                    <User
                      key={user.id}
                      userId={user.id}
                      name={user.name}
                      banned={user.banned}
                    />
                  ))}
                </div>
              </div>
            )}
            {hasHiddenUsers && (
              <div className="text-sm text-muted-foreground px-2 py-1.5">
                +{users.length - MAX_USERS_TO_SHOW} more...
              </div>
            )}
          </div>
        </div>
      </ResizableSidebar>
    );
  }
);

export { RightSidebar };

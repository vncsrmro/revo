import { RoleBadge } from '@/components/role-badge';
import { UserAvatar } from '@/components/user-avatar';
import { useStreamVolumeControl } from '@/components/voice-provider/hooks/use-stream-volume-control';
import { setModViewOpen, setSelectedDmChannelId } from '@/features/app/actions';
import { setDmsOpen } from '@/features/server/actions';
import { useCan, useUserRoles } from '@/features/server/hooks';
import {
  useIsOwnUser,
  useUserById,
  useUserRoleColor
} from '@/features/server/users/hooks';
import { getTRPCClient } from '@/lib/trpc';
import { getTrpcError, Permission } from '@sharkord/shared';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
  Slider
} from '@sharkord/ui';
import { Copy, MessageSquare, Shield, Volume2, VolumeX } from 'lucide-react';
import { memo, useCallback, type ReactNode } from 'react';
import { toast } from 'sonner';

type TUserContextMenuProps = {
  children: ReactNode;
  userId: number;
};

const UserContextMenu = memo(({ children, userId }: TUserContextMenuProps) => {
  const user = useUserById(userId);
  const roleColor = useUserRoleColor(userId);
  const roles = useUserRoles(userId);
  const isOwnUser = useIsOwnUser(userId);
  const can = useCan();
  const { volume, isMuted, setVolume, toggleMute } = useStreamVolumeControl({
    type: 'user',
    userId
  });

  const canModerate =
    can(Permission.MANAGE_USERS) || can(Permission.MANAGE_ROLES);

  const handleOpenDm = useCallback(async () => {
    const trpc = getTRPCClient();
    try {
      const result = await trpc.dms.open.mutate({ userId });
      setDmsOpen(true);
      setSelectedDmChannelId(result.channelId);
    } catch (error) {
      toast.error(getTrpcError(error, 'Não foi possível abrir a DM'));
    }
  }, [userId]);

  const handleOpenModView = useCallback(() => {
    setModViewOpen(true, userId);
  }, [userId]);

  const handleCopyId = useCallback(() => {
    navigator.clipboard.writeText(String(userId));
    toast.success('ID do usuário copiado!');
  }, [userId]);

  if (!user) return <>{children}</>;

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent className="w-64">
        <div className="px-2.5 py-2 space-y-1.5">
          <div className="flex items-center gap-2 min-w-0">
            <UserAvatar
              userId={userId}
              className="h-6 w-6 shrink-0"
              showUserPopover={false}
              showStatusBadge={false}
            />
            <span
              className="text-sm font-medium truncate"
              style={roleColor ? { color: roleColor } : undefined}
            >
              {user.name}
            </span>
          </div>
          {roles.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {roles.map((role) => (
                <RoleBadge key={role.id} role={role} />
              ))}
            </div>
          )}
        </div>

        <ContextMenuSeparator />

        {!isOwnUser && (
          <>
            <ContextMenuItem onClick={handleOpenDm}>
              <MessageSquare className="mr-2 size-4" />
              <span>Enviar Mensagem (DM)</span>
            </ContextMenuItem>

            <ContextMenuSeparator />

            <div
              className="px-2.5 py-2 space-y-2"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Volume do Usuário</span>
                <span>{isMuted ? 'Mutado' : `${volume}%`}</span>
              </div>
              <Slider
                value={[volume]}
                onValueChange={([val]) => setVolume(val ?? 0)}
                min={0}
                max={200}
                step={1}
              />
            </div>

            <ContextMenuItem onClick={toggleMute}>
              {isMuted || volume === 0 ? (
                <>
                  <Volume2 className="mr-2 size-4" />
                  <span>Desmutar Usuário</span>
                </>
              ) : (
                <>
                  <VolumeX className="mr-2 size-4" />
                  <span>Mutar Usuário</span>
                </>
              )}
            </ContextMenuItem>
          </>
        )}

        {canModerate && (
          <>
            <ContextMenuSeparator />
            <ContextMenuItem onClick={handleOpenModView}>
              <Shield className="mr-2 size-4" />
              <span>Cargos e Moderação</span>
            </ContextMenuItem>
          </>
        )}

        <ContextMenuSeparator />

        <ContextMenuItem onClick={handleCopyId}>
          <Copy className="mr-2 size-4" />
          <span>Copiar ID</span>
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
});

export { UserContextMenu };

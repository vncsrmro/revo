import type { IRootState } from '@/features/store';
import { useSelector } from 'react-redux';
import { rolesSelector } from '../roles/selectors';
import {
  filteredUsersSelector,
  isOwnUserSelector,
  ownUserHasRoleSelector,
  ownUserIdSelector,
  ownUserPasswordSetSelector,
  ownUserRoleIdsSelector,
  ownUserSelector,
  userByIdSelector,
  usernamesSelector,
  usersSelector,
  userStatusSelector
} from './selectors';

export const useUsers = () => useSelector(usersSelector);

export const useOwnUserId = () => useSelector(ownUserIdSelector);

export const useOwnUserPasswordSet = () =>
  useSelector(ownUserPasswordSetSelector);

export const useIsOwnUser = (userId: number | null) =>
  useSelector((state: IRootState) =>
    userId !== null ? isOwnUserSelector(state, userId) : false
  );

export const useUserById = (userId: number | null) =>
  useSelector((state: IRootState) =>
    userId !== null ? userByIdSelector(state, userId) : undefined
  );

export const useOwnPublicUser = () =>
  useSelector((state: IRootState) => ownUserSelector(state));

export const useUserStatus = (userId: number) =>
  useSelector((state: IRootState) => userStatusSelector(state, userId));

export const useUsernames = () => useSelector(usernamesSelector);

export const useFilteredUsers = () => useSelector(filteredUsersSelector);

export const useOwnUserRoleIds = () => useSelector(ownUserRoleIdsSelector);

export const useOwnUserHasRole = (roleId: number) =>
  useSelector((state: IRootState) => ownUserHasRoleSelector(state, roleId));

export const useUserRoleColor = (userId: number | null): string | undefined => {
  const user = useUserById(userId);
  const roles = useSelector(rolesSelector);

  if (!user || !user.roleIds?.length) return undefined;

  const userRoles = roles
    .filter(
      (r) => user.roleIds.includes(r.id) && r.color && r.color !== '#ffffff'
    )
    .sort((a, b) => b.id - a.id);

  return userRoles[0]?.color || undefined;
};

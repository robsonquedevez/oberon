import { useQuery } from '@tanstack/react-query';
import { allUsers } from '../../api/pages.js';
import { useApi, useUser } from '../../auth/session-context.js';

/** O vigilante não tem acesso à lista, então ela nem é pedida. */
export function useUsers() {
  const api = useApi();
  const user = useUser();
  return useQuery({
    queryKey: ['users'],
    queryFn: () => allUsers(api),
    enabled: user.role !== 'guard',
  });
}

export function useUserName(): (id: string) => string {
  const users = useUsers();
  const names = new Map(users.data?.map((u) => [u.id, u.name]));
  return (id) => names.get(id) ?? '';
}

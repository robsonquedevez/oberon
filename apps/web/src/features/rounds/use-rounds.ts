import { useQuery } from '@tanstack/react-query';
import { allRounds } from '../../api/pages.js';
import { useApi } from '../../auth/session-context.js';

export function useRounds(status: 'active' | 'cancelled') {
  const api = useApi();
  return useQuery({ queryKey: ['rounds', status], queryFn: () => allRounds(api, { status }) });
}

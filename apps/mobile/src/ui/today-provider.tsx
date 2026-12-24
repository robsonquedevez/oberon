import { errorMessage } from '@oberon/client';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { AppState } from 'react-native';
import type { TodayRow } from '../core/today';
import { today } from '../device/services';
import { useJournal } from './hooks';

const REFRESH = 60_000;

interface TodayState {
  /** Undefined enquanto não chegam. */
  rows: TodayRow[] | undefined;
  offline: boolean;
  error: string | null;
  refresh: () => void;
}

const TodayContext = createContext<TodayState | null>(null);

export function TodayProvider({ guardId, children }: { guardId: string; children: ReactNode }) {
  // Muda quando o servidor responde, para ler de novo o que ele trouxe.
  const [answer, setAnswer] = useState({ offline: false, error: null as string | null });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const read = useCallback(() => today.read(guardId, new Date()), [guardId, answer]);
  const rows = useJournal(read) ?? undefined;

  const refresh = useCallback(() => {
    today.refresh(guardId).then(
      (online) => setAnswer({ offline: !online, error: null }),
      (error: unknown) => setAnswer({ offline: false, error: errorMessage(error) }),
    );
  }, [guardId]);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, REFRESH);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [refresh]);

  const value = useMemo(() => ({ rows, ...answer, refresh }), [rows, answer, refresh]);
  return <TodayContext value={value}>{children}</TodayContext>;
}

export function useToday(): TodayState {
  const state = useContext(TodayContext);
  if (!state) throw new Error('useToday precisa estar dentro de TodayProvider.');
  return state;
}

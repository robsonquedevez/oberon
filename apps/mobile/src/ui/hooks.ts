import type { UserDto } from '@oberon/contracts';
import { errorMessage } from '@oberon/client';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { Reading } from '../core/recorder';
import type { SessionState } from '../core/session';
import { journal, recorder, session } from '../device/services';

export const useSessionState = (): SessionState =>
  useSyncExternalStore(session.subscribe, () => session.state);

/** Só nas telas que exigem login. */
export function useUser(): UserDto | null {
  const state = useSessionState();
  return state.status === 'signed-in' ? state.user : null;
}

export const useLatestReading = (): Reading | null =>
  useSyncExternalStore(recorder.subscribe, () => recorder.latest);

/** Lê do celular e lê de novo a cada mudança na ronda. Undefined enquanto carrega. */
export function useJournal<T>(read: () => Promise<T>): T | undefined {
  const [value, setValue] = useState<T>();
  useEffect(() => {
    let current = true;
    let reading = false;
    let changed = false;
    const update = async () => {
      if (reading) return void (changed = true);
      reading = true;
      do {
        changed = false;
        const next = await read();
        if (current) setValue(() => next);
      } while (changed && current);
      reading = false;
    };
    void update();
    const stop = journal.subscribe(() => void update());
    return () => {
      current = false;
      stop();
    };
  }, [read]);
  return value;
}

/** Uma ação de botão: impede o toque duplo e guarda o erro para mostrar. */
export function useAction<A extends unknown[]>(action: (...args: A) => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const run = useCallback(
    (...args: A) => {
      setBusy(true);
      setError(null);
      action(...args)
        .catch(setError)
        .finally(() => setBusy(false));
    },
    [action],
  );
  return { run, busy, error, message: error === null ? null : errorMessage(error) };
}

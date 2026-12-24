import { ApiClient, errorMessage } from '@oberon/client';
import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { cookieSession } from './cookie-session.js';
import { type Session, SessionContext, type SessionState } from './session-context.js';

export function SessionProvider({ children }: { children: ReactNode }) {
  const queries = useQueryClient();
  const [state, setState] = useState<SessionState>({ status: 'loading' });

  // Os dados em cache são de quem estava conectado: saem junto com a sessão.
  const leave = useCallback(
    (expired: boolean) => {
      setState({ status: 'signed-out', expired });
      queries.clear();
    },
    [queries],
  );

  const api = useMemo(
    () =>
      new ApiClient({
        baseUrl: import.meta.env.VITE_API_URL,
        refreshToken: cookieSession,
        onSignedOut: () => leave(true),
      }),
    [leave],
  );

  const resume = useCallback(() => {
    api.resume().then(
      (user) =>
        setState(user ? { status: 'signed-in', user } : { status: 'signed-out', expired: false }),
      (error: unknown) => setState({ status: 'unreachable', message: errorMessage(error) }),
    );
  }, [api]);

  useEffect(resume, [resume]);

  const session = useMemo<Session>(
    () => ({
      state,
      api,
      async signIn(credentials) {
        const user = await api.signIn(credentials);
        setState({ status: 'signed-in', user });
      },
      async signOut() {
        await api.signOut();
        leave(false);
      },
      retry() {
        setState({ status: 'loading' });
        resume();
      },
    }),
    [state, api, leave, resume],
  );

  return <SessionContext value={session}>{children}</SessionContext>;
}

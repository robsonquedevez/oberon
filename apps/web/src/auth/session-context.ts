import type { SignInInput, UserDto } from '@oberon/contracts';
import { createContext, useContext } from 'react';
import type { ApiClient } from '../api/client.js';

export type SessionState =
  | { status: 'loading' }
  | { status: 'unreachable'; message: string }
  | { status: 'signed-out'; expired: boolean }
  | { status: 'signed-in'; user: UserDto };

export interface Session {
  state: SessionState;
  api: ApiClient;
  signIn: (credentials: Pick<SignInInput, 'email' | 'password'>) => Promise<void>;
  signOut: () => Promise<void>;
  retry: () => void;
}

export const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession precisa estar dentro de SessionProvider.');
  return session;
}

export const useApi = (): ApiClient => useSession().api;

/** Só nas páginas que exigem login. */
export function useUser(): UserDto {
  const { state } = useSession();
  if (state.status !== 'signed-in') throw new Error('Esta página exige login.');
  return state.user;
}

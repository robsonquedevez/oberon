import type { RefreshTokenStore } from '@oberon/client';

/** O token de renovação fica em um cookie HttpOnly: um script malicioso não o leva embora. */
export const cookieSession: RefreshTokenStore = {
  client: 'web',
  read: () => Promise.resolve(null),
  write: () => Promise.resolve(),
  /** Vale para todas as abas, que compartilham o cookie. */
  exclusively: (work) =>
    'locks' in navigator ? navigator.locks.request('oberon-session', work) : work(),
};

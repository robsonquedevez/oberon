import type { Vault } from '../core/session';

/** Só para ver as telas no computador: a sessão dura enquanto a aba estiver aberta. */
export const vault: Vault = {
  get: (key) => Promise.resolve(sessionStorage.getItem(key)),
  set(key, value) {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
    return Promise.resolve();
  },
};

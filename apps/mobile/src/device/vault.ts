import * as SecureStore from 'expo-secure-store';
import type { Vault } from '../core/session';

const options: SecureStore.SecureStoreOptions = {
  // O envio em segundo plano acontece com o celular bloqueado. O token não vai para outro aparelho.
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

/** Keychain no iPhone e Keystore no Android. */
export const vault: Vault = {
  get: (key) => SecureStore.getItemAsync(key, options),
  set: (key, value) =>
    value === null
      ? SecureStore.deleteItemAsync(key, options)
      : SecureStore.setItemAsync(key, value, options),
};

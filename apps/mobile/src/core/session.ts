import { ApiClient, ApiError } from '@oberon/client';
import type { SignInInput, UserDto } from '@oberon/contracts';
import { Listeners } from './listeners';

/** Armazenamento cifrado do celular. */
export interface Vault {
  get(key: string): Promise<string | null>;
  /** Null apaga. */
  set(key: string, value: string | null): Promise<void>;
}

export type SessionState =
  | { status: 'loading' }
  | { status: 'signed-out'; expired: boolean }
  | { status: 'signed-in'; user: UserDto };

const TOKEN = 'refreshToken';
const USER = 'user';

/** Quem está usando o app. Depois de entrar uma vez, o app abre mesmo sem internet. */
export class Session {
  readonly api: ApiClient;
  state: SessionState = { status: 'loading' };
  /** Termina quando o servidor confirma a sessão aberta sem esperar por ele. */
  checked: Promise<void> = Promise.resolve();
  private readonly vault: Vault;
  private readonly listeners = new Listeners();

  constructor(options: { vault: Vault; baseUrl: string; fetch?: typeof globalThis.fetch }) {
    const { vault } = options;
    this.vault = vault;
    this.api = new ApiClient({
      baseUrl: options.baseUrl,
      ...(options.fetch ? { fetch: options.fetch } : {}),
      onSignedOut: () => void this.leave(true),
      refreshToken: {
        client: 'mobile',
        read: () => vault.get(TOKEN),
        write: (token) => vault.set(TOKEN, token),
        // Só existe um cliente da API no app, e ele já faz uma renovação por vez.
        exclusively: (work) => work(),
      },
    });
  }

  subscribe = (listener: () => void): (() => void) => this.listeners.add(listener);

  async open(): Promise<void> {
    const [token, user] = await Promise.all([this.vault.get(TOKEN), this.vault.get(USER)]);
    if (!token || !user) return this.change({ status: 'signed-out', expired: false });
    this.change({ status: 'signed-in', user: JSON.parse(user) as UserDto });
    this.checked = this.check();
  }

  async signIn(credentials: Pick<SignInInput, 'email' | 'password'>): Promise<void> {
    await this.enter(await this.api.signIn(credentials));
  }

  async signOut(): Promise<void> {
    try {
      await this.api.signOut();
    } catch {
      // Sem internet, o token some daqui e vence sozinho no servidor.
      await this.api.forget();
    }
    await this.leave(false);
  }

  private async check(): Promise<void> {
    try {
      const user = await this.api.resume();
      if (user) return await this.enter(user);
      await this.api.forget();
      await this.leave(true);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
    }
  }

  private async enter(user: UserDto): Promise<void> {
    await this.vault.set(USER, JSON.stringify(user));
    this.change({ status: 'signed-in', user });
  }

  private async leave(expired: boolean): Promise<void> {
    await this.vault.set(USER, null);
    this.change({ status: 'signed-out', expired });
  }

  private change(state: SessionState): void {
    this.state = state;
    this.listeners.notify();
  }
}

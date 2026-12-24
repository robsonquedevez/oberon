import type { ErrorDto, SessionDto, SignInInput, UserDto } from '@oberon/contracts';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** Onde fica o token de renovação, que é o que diferencia o web do celular. */
export interface RefreshTokenStore {
  client: 'web' | 'mobile';
  /** Null quando quem guarda é o navegador, em um cookie que o JavaScript não lê. */
  read(): Promise<string | null>;
  /** Null ao sair. */
  write(token: string | null): Promise<void>;
  /** Uma renovação por vez: usar duas vezes o mesmo token encerra a sessão. */
  exclusively<T>(work: () => Promise<T>): Promise<T>;
}

/** Guarda o token de acesso só na memória e renova a sessão sem o usuário perceber. */
export class ApiClient {
  private accessToken: string | null = null;
  private renewal: Promise<UserDto> | null = null;
  private readonly fetch: typeof globalThis.fetch;
  private readonly baseUrl: string;
  private readonly onSignedOut: () => void;
  private readonly refreshToken: RefreshTokenStore;
  private readonly timeoutMs: number;

  constructor(options: {
    onSignedOut: () => void;
    refreshToken: RefreshTokenStore;
    timeoutMs?: number;
    baseUrl?: string | undefined;
    fetch?: typeof globalThis.fetch;
  }) {
    this.onSignedOut = options.onSignedOut;
    this.refreshToken = options.refreshToken;
    this.timeoutMs = options.timeoutMs ?? 30_000;
    this.baseUrl = options.baseUrl ?? '';
    this.fetch = options.fetch ?? ((input, init) => globalThis.fetch(input, init));
  }

  get<T>(path: string): Promise<T> {
    return this.request<T>('GET', path);
  }
  post<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>('POST', path, body);
  }
  put<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>('PUT', path, body);
  }
  patch<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>('PATCH', path, body);
  }
  delete(path: string): Promise<void> {
    return this.request<void>('DELETE', path);
  }

  /** Para rotas públicas, em que um 401 é a resposta final. */
  postPublic<T = void>(path: string, body: unknown): Promise<T> {
    return this.send<T>('POST', path, body);
  }

  async signIn(credentials: Pick<SignInInput, 'email' | 'password'>): Promise<UserDto> {
    return this.accept(
      await this.send<SessionDto>('POST', '/v1/sessions', {
        ...credentials,
        client: this.refreshToken.client,
      }),
    );
  }

  /** Retoma a sessão ao abrir o app. Devolve null se não houver nenhuma. */
  async resume(): Promise<UserDto | null> {
    try {
      return await this.renew();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  }

  async signOut(): Promise<void> {
    await this.send<void>('DELETE', '/v1/sessions', await this.refreshBody());
    await this.forget();
  }

  async changePassword(input: { currentPassword: string; newPassword: string }): Promise<void> {
    await this.accept(
      await this.request<SessionDto>('PUT', '/v1/me/password', {
        ...input,
        client: this.refreshToken.client,
      }),
    );
  }

  private async request<T>(method: Method, path: string, body?: unknown): Promise<T> {
    const tokenUsed = this.accessToken;
    try {
      return await this.send<T>(method, path, body);
    } catch (error) {
      if (!(error instanceof ApiError && error.code === 'UNAUTHENTICATED')) throw error;
    }
    // Outro pedido pode ter renovado enquanto este esperava a resposta.
    if (this.accessToken === tokenUsed) await this.renewOrSignOut();
    return this.send<T>(method, path, body);
  }

  private async renewOrSignOut(): Promise<void> {
    const alreadyRenewing = this.renewal !== null;
    try {
      await this.renew();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401 && !alreadyRenewing) {
        await this.forget();
        this.onSignedOut();
      }
      throw error;
    }
  }

  private renew(): Promise<UserDto> {
    this.renewal ??= this.refreshToken
      .exclusively(async () =>
        this.accept(
          await this.send<SessionDto>('POST', '/v1/sessions/refresh', await this.refreshBody()),
        ),
      )
      .finally(() => (this.renewal = null));
    return this.renewal;
  }

  private async refreshBody(): Promise<{ refreshToken?: string }> {
    const refreshToken = await this.refreshToken.read();
    return refreshToken ? { refreshToken } : {};
  }

  /** Esquece a sessão neste aparelho, mesmo que o servidor não possa ser avisado. */
  async forget(): Promise<void> {
    this.accessToken = null;
    await this.refreshToken.write(null);
  }

  private async accept(session: SessionDto): Promise<UserDto> {
    await this.refreshToken.write(session.refreshToken ?? null);
    this.accessToken = session.accessToken;
    return session.user;
  }

  private async send<T>(method: Method, path: string, body?: unknown): Promise<T> {
    let response: Response;
    let text: string;
    const timeout = new AbortController();
    const timer = setTimeout(() => timeout.abort(), this.timeoutMs);
    try {
      response = await this.fetch(this.baseUrl + path, {
        method,
        signal: timeout.signal,
        credentials: 'include',
        headers: {
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
          ...(this.accessToken ? { authorization: `Bearer ${this.accessToken}` } : {}),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      text = await response.text();
    } catch {
      throw new ApiError(0, 'OFFLINE', 'Sem conexão com o servidor. Verifique sua internet.');
    } finally {
      clearTimeout(timer);
    }

    if (response.ok) return (text ? JSON.parse(text) : undefined) as T;
    throw toError(response.status, text);
  }
}

function toError(status: number, text: string): ApiError {
  try {
    const { code, message } = JSON.parse(text) as ErrorDto;
    if (code && message) return new ApiError(status, code, message);
  } catch {
    // Um proxy no caminho pode responder algo que não é JSON.
  }
  return new ApiError(status, 'UNKNOWN', 'O servidor não respondeu como esperado. Tente de novo.');
}

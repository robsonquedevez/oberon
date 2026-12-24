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

/**
 * Guarda o token de acesso só na memória. O de renovação fica em um cookie que o JavaScript
 * não consegue ler, então um script malicioso não leva a sessão embora.
 */
export class ApiClient {
  private accessToken: string | null = null;
  private renewal: Promise<UserDto> | null = null;
  private readonly fetch: typeof globalThis.fetch;
  private readonly baseUrl: string;
  private readonly onSignedOut: () => void;

  constructor(options: {
    onSignedOut: () => void;
    baseUrl?: string | undefined;
    fetch?: typeof globalThis.fetch;
  }) {
    this.onSignedOut = options.onSignedOut;
    this.baseUrl = options.baseUrl ?? '';
    this.fetch = options.fetch ?? ((input, init) => globalThis.fetch(input, init));
  }

  get<T>(path: string): Promise<T> {
    return this.request<T>('GET', path);
  }
  post<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>('POST', path, body);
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
    return this.accept(await this.send<SessionDto>('POST', '/v1/sessions', credentials));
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
    await this.send<void>('DELETE', '/v1/sessions');
    this.accessToken = null;
  }

  async changePassword(input: { currentPassword: string; newPassword: string }): Promise<void> {
    this.accept(await this.request<SessionDto>('PUT', '/v1/me/password', input));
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
        this.accessToken = null;
        this.onSignedOut();
      }
      throw error;
    }
  }

  private renew(): Promise<UserDto> {
    this.renewal ??= this.exclusively(async () =>
      this.accept(await this.send<SessionDto>('POST', '/v1/sessions/refresh', {})),
    ).finally(() => (this.renewal = null));
    return this.renewal;
  }

  /**
   * Uma aba por vez. A API encerra a sessão se o mesmo token de renovação for usado duas vezes,
   * o que duas abas renovando juntas fariam.
   */
  private exclusively<T>(work: () => Promise<T>): Promise<T> {
    return 'locks' in navigator ? navigator.locks.request('oberon-session', work) : work();
  }

  private accept(session: SessionDto): UserDto {
    this.accessToken = session.accessToken;
    return session.user;
  }

  private async send<T>(method: Method, path: string, body?: unknown): Promise<T> {
    let response: Response;
    try {
      response = await this.fetch(this.baseUrl + path, {
        method,
        credentials: 'include',
        headers: {
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
          ...(this.accessToken ? { authorization: `Bearer ${this.accessToken}` } : {}),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch {
      throw new ApiError(0, 'OFFLINE', 'Sem conexão com o servidor. Verifique sua internet.');
    }

    const text = await response.text();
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

import { Test } from '@nestjs/testing';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import pg from 'pg';
import { expect, inject, vi } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { RecordingNotifier } from '../../src/identity/application/testing/in-memory.js';
import { TrackRetention } from '../../src/executions/infrastructure/track-retention.js';
import { NOTIFIER } from '../../src/identity/infrastructure/identity.module.js';
import { configureApp, createAdapter } from '../../src/shared/infrastructure/http/configure-app.js';
import type { Config } from '../../src/shared/infrastructure/config.js';

export const PASSWORD = 'cavalo bateria grampo';
export const WEB_ORIGIN = 'https://app.oberon.test';
const COMPANIES = { alfa: '11222333000181', beta: '12ABC34501DE35' };

export async function startApp(overrides: Partial<Config> = {}) {
  const config: Config = {
    nodeEnv: 'test',
    port: 0,
    databaseUrl: inject('databaseUrl'),
    jwtSecret: 'segredo-de-teste-com-mais-de-32-caracteres',
    webOrigin: WEB_ORIGIN,
    smtpUrl: 'smtp://localhost:1',
    mailFrom: 'oberon@oberon.test',
    trustProxy: false,
    rateLimits: false,
    ...overrides,
  };
  const notifier = new RecordingNotifier();
  const testing = await Test.createTestingModule({ imports: [AppModule.with(config)] })
    .overrideProvider(NOTIFIER)
    .useValue(notifier)
    .compile();
  const app = testing.createNestApplication<NestFastifyApplication>(createAdapter(config), {
    logger: false,
  });
  await configureApp(app, config);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  const owner = new pg.Pool({ connectionString: inject('ownerDatabaseUrl') });

  async function request(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    url: string,
    options: { body?: object; token?: string; headers?: Record<string, string> } = {},
  ) {
    const response = await app.inject({
      method,
      url,
      headers: {
        ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
        ...options.headers,
      },
      ...(options.body ? { payload: options.body } : {}),
    });
    return {
      status: response.statusCode,
      headers: response.headers,
      cookies: response.cookies,

      body: response.body ? JSON.parse(response.body) : null,
    };
  }

  async function signIn(email: string, password = PASSWORD) {
    return request('POST', '/v1/sessions', { body: { email, password, client: 'mobile' } });
  }

  async function activate(email: string) {
    await request('POST', '/v1/passwords', {
      body: { token: notifier.lastTokenFor(email), password: PASSWORD },
    });
    const { body } = await signIn(email);
    return {
      id: body.user.id as string,
      token: body.accessToken as string,
      refreshToken: body.refreshToken as string,
      email,
    };
  }

  /** Cadastra uma empresa e devolve o administrador já com sessão. */
  async function company(name: keyof typeof COMPANIES) {
    const email = `admin@${name}.com`;
    await request('POST', '/v1/companies', {
      body: { cnpj: COMPANIES[name], companyName: name, adminName: 'Admin', adminEmail: email },
    });
    return activate(email);
  }

  async function guard(admin: { token: string }, email: string) {
    await request('POST', '/v1/users', {
      token: admin.token,
      body: { name: 'Vigilante', email, role: 'guard' },
    });
    return activate(email);
  }

  /** Trava a tabela até haver `waiting` pedidos parados no banco, para forçar a disputa entre eles. */
  async function whileLocked<T>(
    table: 'users' | 'executions',
    waiting: number,
    work: () => Promise<T>,
  ) {
    const holder = await owner.connect();
    try {
      await holder.query('BEGIN');
      await holder.query(`SELECT id FROM ${table} FOR UPDATE`);
      const result = work();
      await vi.waitFor(async () => {
        const { rows } = await owner.query(
          `SELECT count(*)::int AS waiting FROM pg_stat_activity
           WHERE datname = current_database() AND wait_event_type = 'Lock'`,
        );
        expect(rows[0].waiting).toBe(waiting);
      }, 5_000);
      await holder.query('COMMIT');
      return await result;
    } finally {
      holder.release(true);
    }
  }

  return {
    app,
    purgeTracks: () => app.get(TrackRetention).purge(),
    owner,
    notifier,
    request,
    signIn,
    activate,
    company,
    guard,
    whileLocked,
    reset: () =>
      owner.query(
        'TRUNCATE companies, users, user_tokens, sessions, rounds, executions, track_points, audit_entries CASCADE',
      ),
    close: async () => {
      await app.close();
      await owner.end();
    },
  };
}

export type TestApp = Awaited<ReturnType<typeof startApp>>;

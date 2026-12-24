import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

const env = {
  DATABASE_URL: 'postgres://u:p@localhost/oberon',
  JWT_SECRET: 'x'.repeat(32),
  WEB_ORIGIN: 'https://app.oberon.test/',
  SMTP_URL: 'smtp://localhost:1025',
  MAIL_FROM: 'a@b.com',
};

describe('loadConfig', () => {
  it('assume produção e normaliza o endereço do web', () => {
    expect(loadConfig(env)).toMatchObject({
      nodeEnv: 'production',
      webOrigin: 'https://app.oberon.test',
      trustProxy: false,
    });
  });

  it('recusa HTTP em produção', () => {
    expect(() => loadConfig({ ...env, WEB_ORIGIN: 'http://app.oberon.test' })).toThrow(/HTTPS/);
  });

  it('aponta o segredo fraco sem mostrar o valor', () => {
    const load = () => loadConfig({ ...env, JWT_SECRET: 'fraquinho' });
    expect(load).toThrow(/JWT_SECRET/);
    expect(load).not.toThrow(/fraquinho/);
  });
});

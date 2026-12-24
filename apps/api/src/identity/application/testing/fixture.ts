import { createIdentity } from '../identity.js';
import {
  FakeAccessTokens,
  FakeClock,
  FakeHasher,
  FakeSecretTokens,
  InMemoryDatabase,
  RecordingNotifier,
  SequentialIds,
} from './in-memory.js';

export const PASSWORD = 'cavalo bateria grampo';

export function setup() {
  const db = new InMemoryDatabase();
  const clock = new FakeClock();
  const hasher = new FakeHasher();
  const notifier = new RecordingNotifier();
  const identity = createIdentity({
    store: db,
    locator: db,
    clock,
    ids: new SequentialIds(),
    secrets: new FakeSecretTokens(),
    hasher,
    accessTokens: new FakeAccessTokens(clock),
    notifier,
  });

  async function activate(email: string, password = PASSWORD) {
    await identity.definePassword.execute({ token: notifier.lastTokenFor(email), password });
    return userByEmail(email);
  }

  function userByEmail(email: string) {
    const user = db.state.users.find((u) => u.email === email);
    if (!user) throw new Error(`Usuário ${email} não existe`);
    return user;
  }

  /** Empresa com um administrador já ativo. */
  async function company(email = 'ana@alfa.com', cnpj = '11222333000181') {
    await identity.registerCompany.execute({
      cnpj,
      companyName: 'Alfa Segurança',
      adminName: 'Ana Souza',
      adminEmail: email,
    });
    return activate(email);
  }

  async function guard(admin: Awaited<ReturnType<typeof company>>, email = 'beto@alfa.com') {
    await identity.inviteUser.execute(admin, { name: 'Beto Lima', email, role: 'guard' });
    return activate(email);
  }

  return { db, clock, hasher, notifier, identity, activate, userByEmail, company, guard };
}

export const DAY = 24 * 60 * 60 * 1000;

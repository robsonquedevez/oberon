import { describe, expect, it } from 'vitest';
import { DAY, PASSWORD, setup } from './testing/fixture.js';

const code = (value: string) => expect.objectContaining({ code: value });
const request = {
  cnpj: '11.222.333/0001-81',
  companyName: 'Alfa Segurança',
  adminName: 'Ana Souza',
  adminEmail: 'Ana@Alfa.com',
};

describe('cadastro de empresa', () => {
  it('cria a empresa e convida o administrador, que só entra depois de confirmar o e-mail', async () => {
    const t = setup();
    await t.identity.registerCompany.execute(request);

    const admin = t.userByEmail('ana@alfa.com');
    expect(admin.role).toBe('admin');
    expect(admin.canSignIn).toBe(false);
    expect(t.notifier.sent).toEqual([
      { kind: 'invite', to: 'ana@alfa.com', token: expect.any(String) },
    ]);
  });

  it('recusa CNPJ já cadastrado e não deixa usuário órfão', async () => {
    const t = setup();
    await t.identity.registerCompany.execute(request);
    await expect(
      t.identity.registerCompany.execute({ ...request, adminEmail: 'outra@alfa.com' }),
    ).rejects.toThrow(code('COMPANY_ALREADY_REGISTERED'));
    expect(t.db.state.users).toHaveLength(1);
  });

  it('recusa e-mail já usado e não deixa empresa órfã', async () => {
    const t = setup();
    await t.identity.registerCompany.execute(request);
    await expect(
      t.identity.registerCompany.execute({ ...request, cnpj: '12ABC34501DE35' }),
    ).rejects.toThrow(code('EMAIL_ALREADY_IN_USE'));
    expect(t.db.state.companies).toHaveLength(1);
  });
});

describe('convite', () => {
  it('cria o usuário na empresa de quem convida, sem senha', async () => {
    const t = setup();
    const admin = await t.company();
    await t.identity.inviteUser.execute(admin, {
      name: 'Beto',
      email: 'beto@alfa.com',
      role: 'guard',
    });
    const guard = t.userByEmail('beto@alfa.com');
    expect(guard.companyId).toBe(admin.companyId);
    expect(guard.passwordHash).toBeNull();
  });

  it('vigilante não convida ninguém', async () => {
    const t = setup();
    const guard = await t.guard(await t.company());
    await expect(
      t.identity.inviteUser.execute(guard, { name: 'X', email: 'x@alfa.com', role: 'admin' }),
    ).rejects.toThrow(code('FORBIDDEN'));
  });

  it('o link vale uma única vez', async () => {
    const t = setup();
    await t.company();
    const token = t.notifier.lastTokenFor('ana@alfa.com');
    await expect(
      t.identity.definePassword.execute({ token, password: 'outra senha comprida' }),
    ).rejects.toThrow(code('INVALID_LINK'));
  });

  it('o link vence em 3 dias', async () => {
    const t = setup();
    await t.identity.registerCompany.execute(request);
    t.clock.advance(3 * DAY);
    await expect(t.activate('ana@alfa.com')).rejects.toThrow(code('INVALID_LINK'));
  });

  it('uma senha fraca não gasta o link', async () => {
    const t = setup();
    await t.identity.registerCompany.execute(request);
    await expect(t.activate('ana@alfa.com', 'curta')).rejects.toThrow(code('WEAK_PASSWORD'));
    expect((await t.activate('ana@alfa.com')).canSignIn).toBe(true);
  });
});

describe('recuperação de senha', () => {
  it('troca a senha e encerra as sessões abertas', async () => {
    const t = setup();
    await t.company();
    const old = await t.identity.signIn.execute({ email: 'ana@alfa.com', password: PASSWORD });

    await t.identity.requestPasswordReset.execute({ email: 'ANA@alfa.com' });
    await t.activate('ana@alfa.com', 'nova senha comprida');

    await expect(
      t.identity.signIn.execute({ email: 'ana@alfa.com', password: PASSWORD }),
    ).rejects.toThrow(code('INVALID_CREDENTIALS'));
    await expect(
      t.identity.refreshSession.execute({ refreshToken: old.refreshToken }),
    ).rejects.toThrow(code('SESSION_EXPIRED'));
    await t.identity.signIn.execute({ email: 'ana@alfa.com', password: 'nova senha comprida' });
  });

  it('o link vence em 1 hora', async () => {
    const t = setup();
    await t.company();
    await t.identity.requestPasswordReset.execute({ email: 'ana@alfa.com' });
    t.clock.advance(60 * 60 * 1000);
    await expect(t.activate('ana@alfa.com')).rejects.toThrow(code('INVALID_LINK'));
  });

  it('pedir um link novo invalida o anterior', async () => {
    const t = setup();
    await t.company();
    await t.identity.requestPasswordReset.execute({ email: 'ana@alfa.com' });
    const first = t.notifier.lastTokenFor('ana@alfa.com');
    await t.identity.requestPasswordReset.execute({ email: 'ana@alfa.com' });
    await expect(
      t.identity.definePassword.execute({ token: first, password: 'nova senha comprida' }),
    ).rejects.toThrow(code('INVALID_LINK'));
  });

  it('não revela se o e-mail existe', async () => {
    const t = setup();
    await expect(
      t.identity.requestPasswordReset.execute({ email: 'ninguem@alfa.com' }),
    ).resolves.toBeUndefined();
    expect(t.notifier.sent).toHaveLength(0);
  });

  it('quem ainda não aceitou o convite recebe outro convite', async () => {
    const t = setup();
    await t.identity.registerCompany.execute(request);
    await t.identity.requestPasswordReset.execute({ email: 'ana@alfa.com' });
    expect(t.notifier.sent.map((m) => m.kind)).toEqual(['invite', 'invite']);
  });

  it('usuário desativado não recebe link', async () => {
    const t = setup();
    const admin = await t.company();
    const guard = await t.guard(admin);
    await t.identity.deactivateUser.execute(admin, guard.id);
    const before = t.notifier.sent.length;
    await t.identity.requestPasswordReset.execute({ email: guard.email });
    expect(t.notifier.sent).toHaveLength(before);
  });
});

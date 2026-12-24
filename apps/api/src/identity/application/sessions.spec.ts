import { describe, expect, it } from 'vitest';
import { DAY, PASSWORD, setup } from './testing/fixture.js';

const code = (value: string) => expect.objectContaining({ code: value });
const credentials = { email: 'ana@alfa.com', password: PASSWORD };

describe('login', () => {
  it('devolve os tokens e os dados de quem entrou', async () => {
    const t = setup();
    const admin = await t.company();
    const session = await t.identity.signIn.execute({ ...credentials, email: 'ANA@alfa.com' });
    expect(session.user.id).toBe(admin.id);
    expect(await t.identity.identify.execute(session.accessToken)).toMatchObject({ id: admin.id });
  });

  it('dá a mesma resposta para senha errada, e-mail desconhecido e e-mail malformado', async () => {
    const t = setup();
    await t.company();
    for (const attempt of [
      { ...credentials, password: 'errada errada' },
      { ...credentials, email: 'ninguem@alfa.com' },
      { ...credentials, email: 'nao-e-email' },
    ]) {
      await expect(t.identity.signIn.execute(attempt)).rejects.toThrow(code('INVALID_CREDENTIALS'));
    }
    expect(t.hasher.verified).toHaveLength(3);
  });

  it('usuário desativado não entra', async () => {
    const t = setup();
    const admin = await t.company();
    const guard = await t.guard(admin);
    await t.identity.deactivateUser.execute(admin, guard.id);
    await expect(
      t.identity.signIn.execute({ email: guard.email, password: PASSWORD }),
    ).rejects.toThrow(code('INVALID_CREDENTIALS'));
  });
});

describe('renovação da sessão', () => {
  it('troca o token a cada uso', async () => {
    const t = setup();
    await t.company();
    const first = await t.identity.signIn.execute(credentials);
    const second = await t.identity.refreshSession.execute({ refreshToken: first.refreshToken });
    expect(second.refreshToken).not.toBe(first.refreshToken);
    await t.identity.refreshSession.execute({ refreshToken: second.refreshToken });
  });

  it('reusar um token antigo derruba toda a sessão e fica registrado', async () => {
    const t = setup();
    await t.company();
    const first = await t.identity.signIn.execute(credentials);
    const second = await t.identity.refreshSession.execute({ refreshToken: first.refreshToken });

    for (const refreshToken of [first.refreshToken, second.refreshToken]) {
      await expect(t.identity.refreshSession.execute({ refreshToken })).rejects.toThrow(
        code('SESSION_EXPIRED'),
      );
    }
    expect(t.db.state.audit.map((a) => a.action)).toContain('session.reuse_detected');
  });

  it('expira 30 dias depois do login, mesmo com renovações', async () => {
    const t = setup();
    await t.company();
    const first = await t.identity.signIn.execute(credentials);
    t.clock.advance(29 * DAY);
    const second = await t.identity.refreshSession.execute({ refreshToken: first.refreshToken });
    t.clock.advance(DAY);
    await expect(
      t.identity.refreshSession.execute({ refreshToken: second.refreshToken }),
    ).rejects.toThrow(code('SESSION_EXPIRED'));
  });

  it('sair encerra a sessão, e sair de novo não é erro', async () => {
    const t = setup();
    await t.company();
    const { refreshToken } = await t.identity.signIn.execute(credentials);
    await t.identity.signOut.execute({ refreshToken });
    await t.identity.signOut.execute({ refreshToken });
    await expect(t.identity.refreshSession.execute({ refreshToken })).rejects.toThrow(
      code('SESSION_EXPIRED'),
    );
  });
});

describe('troca de senha', () => {
  it('exige a senha atual', async () => {
    const t = setup();
    const admin = await t.company();
    await expect(
      t.identity.changePassword.execute(admin, {
        currentPassword: 'errada errada',
        newPassword: 'nova senha comprida',
      }),
    ).rejects.toThrow(code('WRONG_PASSWORD'));
  });

  it('encerra as outras sessões e abre uma nova', async () => {
    const t = setup();
    const admin = await t.company();
    const old = await t.identity.signIn.execute(credentials);
    const fresh = await t.identity.changePassword.execute(admin, {
      currentPassword: PASSWORD,
      newPassword: 'nova senha comprida',
    });
    await expect(
      t.identity.refreshSession.execute({ refreshToken: old.refreshToken }),
    ).rejects.toThrow(code('SESSION_EXPIRED'));
    await t.identity.refreshSession.execute({ refreshToken: fresh.refreshToken });
  });
});

describe('identificação de quem faz o pedido', () => {
  it('um token válido deixa de servir assim que o usuário é desativado', async () => {
    const t = setup();
    const admin = await t.company();
    const guard = await t.guard(admin);
    const { accessToken } = await t.identity.signIn.execute({
      email: guard.email,
      password: PASSWORD,
    });
    await t.identity.deactivateUser.execute(admin, guard.id);
    await expect(t.identity.identify.execute(accessToken)).rejects.toThrow(code('UNAUTHENTICATED'));
  });

  it('recusa token inválido', async () => {
    const t = setup();
    await expect(t.identity.identify.execute('lixo')).rejects.toThrow(code('UNAUTHENTICATED'));
  });
});

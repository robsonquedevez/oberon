import { describe, expect, it } from 'vitest';
import { PASSWORD, setup } from './testing/fixture.js';

const code = (value: string) => expect.objectContaining({ code: value });

describe('gestão de usuários', () => {
  it('lista só os usuários da própria empresa, em páginas', async () => {
    const t = setup();
    const admin = await t.company();
    await t.guard(admin, 'b@alfa.com');
    await t.guard(admin, 'c@alfa.com');
    await t.company('zeca@beta.com', '12ABC34501DE35');

    const first = await t.identity.listUsers.execute(admin, { limit: 2, cursor: null });
    expect(first.users).toHaveLength(2);
    const second = await t.identity.listUsers.execute(admin, {
      limit: 2,
      cursor: first.nextCursor,
    });
    expect(second.nextCursor).toBeNull();
    const emails = [...first.users, ...second.users].map((u) => u.email).sort();
    expect(emails).toEqual(['ana@alfa.com', 'b@alfa.com', 'c@alfa.com']);
  });

  it('administrador altera nome e perfil', async () => {
    const t = setup();
    const admin = await t.company();
    const guard = await t.guard(admin);
    const updated = await t.identity.updateUser.execute(admin, guard.id, {
      name: 'Beto Silva',
      role: 'admin',
    });
    expect(updated).toMatchObject({ name: 'Beto Silva', role: 'admin' });
  });

  it('vigilante não lista, não altera e não desativa', async () => {
    const t = setup();
    const admin = await t.company();
    const guard = await t.guard(admin);
    await expect(t.identity.listUsers.execute(guard, { limit: 10, cursor: null })).rejects.toThrow(
      code('FORBIDDEN'),
    );
    await expect(t.identity.updateUser.execute(guard, guard.id, { role: 'admin' })).rejects.toThrow(
      code('FORBIDDEN'),
    );
    await expect(t.identity.deactivateUser.execute(guard, admin.id)).rejects.toThrow(
      code('FORBIDDEN'),
    );
  });

  it('supervisor vê os usuários, mas não altera ninguém nem se promove', async () => {
    const t = setup();
    const admin = await t.company();
    await t.identity.inviteUser.execute(admin, {
      name: 'Sara',
      email: 'sara@alfa.com',
      role: 'supervisor',
    });
    const supervisor = await t.activate('sara@alfa.com');
    const { users } = await t.identity.listUsers.execute(supervisor, { limit: 10, cursor: null });
    expect(users).toHaveLength(2);
    for (const attempt of [
      t.identity.updateUser.execute(supervisor, supervisor.id, { role: 'admin' }),
      t.identity.deactivateUser.execute(supervisor, admin.id),
      t.identity.inviteUser.execute(supervisor, { name: 'X', email: 'x@x.com', role: 'guard' }),
    ]) {
      await expect(attempt).rejects.toThrow(code('FORBIDDEN'));
    }
  });

  it('usuário de outra empresa parece não existir', async () => {
    const t = setup();
    const admin = await t.company();
    const outsider = await t.company('zeca@beta.com', '12ABC34501DE35');
    await expect(
      t.identity.updateUser.execute(admin, outsider.id, { name: 'Invadido' }),
    ).rejects.toThrow(code('USER_NOT_FOUND'));
    await expect(t.identity.deactivateUser.execute(admin, outsider.id)).rejects.toThrow(
      code('USER_NOT_FOUND'),
    );
  });

  it('a empresa nunca fica sem administrador ativo', async () => {
    const t = setup();
    const admin = await t.company();
    // Um segundo administrador apenas convidado ainda não conta.
    await t.identity.inviteUser.execute(admin, {
      name: 'Caio',
      email: 'caio@alfa.com',
      role: 'admin',
    });
    await expect(t.identity.updateUser.execute(admin, admin.id, { role: 'guard' })).rejects.toThrow(
      code('LAST_ADMIN'),
    );
    await expect(t.identity.deactivateUser.execute(admin, admin.id)).rejects.toThrow(
      code('LAST_ADMIN'),
    );

    await t.activate('caio@alfa.com');
    await t.identity.deactivateUser.execute(admin, admin.id);
    expect(t.userByEmail('ana@alfa.com').status).toBe('deactivated');
  });

  it('desativar encerra sessões e convites pendentes', async () => {
    const t = setup();
    const admin = await t.company();
    const guard = await t.guard(admin);
    const { refreshToken } = await t.identity.signIn.execute({
      email: guard.email,
      password: PASSWORD,
    });
    await t.identity.inviteUser.execute(admin, {
      name: 'Davi',
      email: 'davi@alfa.com',
      role: 'guard',
    });
    await t.identity.deactivateUser.execute(admin, guard.id);
    await t.identity.deactivateUser.execute(admin, t.userByEmail('davi@alfa.com').id);

    await expect(t.identity.refreshSession.execute({ refreshToken })).rejects.toThrow(
      code('SESSION_EXPIRED'),
    );
    await expect(t.activate('davi@alfa.com')).rejects.toThrow(code('INVALID_LINK'));
  });

  it('registra quem fez cada mudança', async () => {
    const t = setup();
    const admin = await t.company();
    const guard = await t.guard(admin);
    await t.identity.deactivateUser.execute(admin, guard.id);
    expect(t.db.state.audit.at(-1)).toMatchObject({
      action: 'user.deactivated',
      actorId: admin.id,
      targetId: guard.id,
      companyId: admin.companyId,
    });
  });
});

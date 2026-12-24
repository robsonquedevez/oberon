import { describe, expect, it } from 'vitest';
import { Email } from './email.js';
import { type Role, User } from './user.js';

const now = new Date('2026-12-24T12:00:00Z');

function invited(role: Role = 'guard') {
  return User.invite({
    id: 'u1',
    companyId: 'c1',
    name: ' Ana Souza ',
    email: Email.parse('ana@empresa.com'),
    role,
    now,
  });
}

describe('User', () => {
  it('nasce convidado, sem senha e sem poder entrar', () => {
    const user = invited();
    expect(user.name).toBe('Ana Souza');
    expect(user.status).toBe('invited');
    expect(user.passwordHash).toBeNull();
    expect(user.canSignIn).toBe(false);
  });

  it('fica ativo ao definir a senha', () => {
    const user = invited().withPassword('hash');
    expect(user.status).toBe('active');
    expect(user.canSignIn).toBe(true);
  });

  it('desativado perde o acesso e não volta ao trocar a senha', () => {
    const user = invited().withPassword('hash').deactivate();
    expect(user.canSignIn).toBe(false);
    expect(() => user.withPassword('outra')).toThrow(
      expect.objectContaining({ code: 'USER_DEACTIVATED' }),
    );
  });

  it('recusa nome vazio', () => {
    expect(() => invited().rename('   ')).toThrow(
      expect.objectContaining({ code: 'INVALID_NAME' }),
    );
  });

  it.each<[Role, boolean, boolean, boolean]>([
    // perfil, gerencia usuários, vê usuários, gerencia rondas
    ['admin', true, true, true],
    ['supervisor', false, true, true],
    ['guard', false, false, false],
  ])('permissões do perfil %s', (role, managesUsers, readsUsers, managesRounds) => {
    const user = invited(role);
    expect(user.can('users:manage')).toBe(managesUsers);
    expect(user.can('users:read')).toBe(readsUsers);
    expect(user.can('rounds:manage')).toBe(managesRounds);
  });
});

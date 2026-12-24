import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { admin, failure, guard, renderApp } from './testing/render-app.js';

describe('entrada', () => {
  it('sem sessão, pede login e depois volta para a página pedida', async () => {
    const app = renderApp({ path: '/usuarios' });
    await app.user.type(await screen.findByLabelText(/e-mail/i), 'ana@alfa.com');
    await app.user.type(screen.getByLabelText(/^senha/i), 'uma senha boa');
    await app.user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByRole('heading', { name: 'Usuários' })).toBeVisible();
    expect(app.sent('POST /v1/sessions')).toEqual([
      { email: 'ana@alfa.com', password: 'uma senha boa', client: 'web' },
    ]);
  });

  it('mostra o motivo quando o login é recusado', async () => {
    const app = renderApp({
      handlers: {
        'POST /v1/sessions': () => failure(401, 'INVALID_CREDENTIALS', 'E-mail ou senha errados.'),
      },
    });
    await app.user.type(await screen.findByLabelText(/e-mail/i), 'ana@alfa.com');
    await app.user.type(screen.getByLabelText(/^senha/i), 'errada');
    await app.user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha errados.');
  });

  it('servidor fora do ar não vira "desconectado": oferece tentar de novo', async () => {
    let up = false;
    const app = renderApp({
      handlers: {
        'POST /v1/sessions/refresh': () =>
          up
            ? { body: { user: admin, accessToken: 't', accessTokenExpiresAt: '' } }
            : failure(503, 'UNAVAILABLE', 'Fora do ar.'),
      },
    });
    const retry = await screen.findByRole('button', { name: 'Tentar de novo' });
    up = true;
    await app.user.click(retry);
    expect(await screen.findByRole('heading', { name: 'Hoje' })).toBeVisible();
  });

  it('sair encerra a sessão e volta ao login', async () => {
    const app = renderApp({ user: admin });
    await app.user.click(await screen.findByRole('button', { name: 'Sair' }));
    expect(await screen.findByRole('button', { name: 'Entrar' })).toBeVisible();
    expect(app.sent('DELETE /v1/sessions')).toHaveLength(1);
  });

  it('define a senha com o token do link', async () => {
    const app = renderApp({
      path: '/definir-senha#abc123',
      handlers: { 'POST /v1/passwords': () => ({ status: 204 }) },
    });
    await app.user.type(await screen.findByLabelText(/^nova senha/i), 'uma senha bem boa');
    await app.user.type(screen.getByLabelText(/repita/i), 'uma senha diferente');
    await app.user.click(screen.getByRole('button', { name: 'Salvar senha' }));
    expect(screen.getByText('As senhas não são iguais.')).toBeVisible();
    expect(app.sent('POST /v1/passwords')).toEqual([]);

    await app.user.clear(screen.getByLabelText(/repita/i));
    await app.user.type(screen.getByLabelText(/repita/i), 'uma senha bem boa');
    await app.user.click(screen.getByRole('button', { name: 'Salvar senha' }));
    expect(await screen.findByText(/senha salva/i)).toBeVisible();
    expect(app.sent('POST /v1/passwords')).toEqual([
      { token: 'abc123', password: 'uma senha bem boa' },
    ]);
  });

  it('recuperar senha responde igual exista ou não a conta', async () => {
    const app = renderApp({
      path: '/recuperar-senha',
      handlers: { 'POST /v1/password-resets': () => ({ status: 202 }) },
    });
    await app.user.type(await screen.findByLabelText(/e-mail/i), 'x@y.com');
    await app.user.click(screen.getByRole('button', { name: 'Enviar link' }));
    expect(await screen.findByText(/se houver uma conta/i)).toBeVisible();
  });
});

describe('perfis', () => {
  it('o vigilante vê só a própria agenda e não abre as outras páginas', async () => {
    const app = renderApp({ user: guard, path: '/usuarios' });
    expect(await screen.findByRole('heading', { name: 'Hoje' })).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Usuários' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Rondas' })).not.toBeInTheDocument();
    expect(app.requests.map((r) => r.route)).not.toContain('GET /v1/users');
  });

  it('o supervisor consulta usuários, mas não os altera', async () => {
    renderApp({ user: { ...admin, role: 'supervisor' }, path: '/usuarios' });
    expect(await screen.findByText('Bruno Lima')).toBeVisible();
    expect(screen.queryByRole('button', { name: /convidar/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /editar/i })).not.toBeInTheDocument();
  });
});

describe('usuários', () => {
  it('convida e mostra a lista atualizada', async () => {
    const users = [admin];
    const carla = { ...guard, id: 'c', name: 'Carla Dias', status: 'invited' as const };
    const app = renderApp({
      user: admin,
      path: '/usuarios',
      handlers: {
        'GET /v1/users': () => ({ body: { users, nextCursor: null } }),
        'POST /v1/users': () => {
          users.push(carla);
          return { status: 201, body: carla };
        },
      },
    });
    await app.user.click(await screen.findByRole('button', { name: 'Convidar usuário' }));
    const dialog = await screen.findByRole('dialog');
    await app.user.type(within(dialog).getByLabelText(/nome/i), 'Carla Dias');
    await app.user.type(within(dialog).getByLabelText(/e-mail/i), 'carla@alfa.com');
    await app.user.click(within(dialog).getByRole('button', { name: 'Enviar convite' }));
    expect(await screen.findByText('Carla Dias')).toBeVisible();
    expect(app.sent('POST /v1/users')).toEqual([
      { name: 'Carla Dias', email: 'carla@alfa.com', role: 'guard' },
    ]);
  });

  it('só desativa depois de confirmar', async () => {
    const app = renderApp({
      user: admin,
      path: '/usuarios',
      handlers: { 'DELETE /v1/users/guard-1': () => ({ status: 204 }) },
    });
    await app.user.click(await screen.findByRole('button', { name: 'Desativar Bruno Lima' }));
    expect(app.sent('DELETE /v1/users/guard-1')).toHaveLength(0);
    const dialog = await screen.findByRole('dialog');
    await app.user.click(within(dialog).getByRole('button', { name: 'Desativar' }));
    await waitFor(() => expect(app.sent('DELETE /v1/users/guard-1')).toHaveLength(1));
  });
});

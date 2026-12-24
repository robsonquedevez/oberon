import type { RoundDto } from '@oberon/contracts';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, localToday } from '../../lib/format.js';
import { admin, failure, guard, renderApp } from '../../testing/render-app.js';

// O mapa de verdade é testado no navegador. Aqui, um botão faz o papel do clique nele.
vi.mock('../../components/map.js', () => ({
  RoundMap: ({ onAdd }: { onAdd: (p: { latitude: number; longitude: number }) => void }) => (
    <button onClick={() => onAdd({ latitude: -22.5, longitude: -47.4 })}>clique no mapa</button>
  ),
}));

const today = localToday();
const round: RoundDto = {
  id: 'r1',
  title: 'Galpão',
  guardId: guard.id,
  status: 'active',
  checkpoints: [{ id: 'c1', name: 'Portaria', latitude: -22, longitude: -47, radiusMeters: 30 }],
  schedule: {
    startsOn: '2026-01-01',
    endsOn: null,
    startTime: '08:00',
    endTime: '10:00',
    weekdays: [1],
    timeZone: 'America/Sao_Paulo',
  },
  createdAt: '2026-01-01T00:00:00.000Z',
};
const isoIn = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();

beforeEach(() => vi.unstubAllGlobals());

describe('Hoje', () => {
  it('inclui a ronda de ontem que ainda não terminou e deixa de fora a que já terminou', async () => {
    const yesterday = addDays(today, -1);
    const item = (title: string, date: string, start: number, end: number) => ({
      date,
      startsAt: isoIn(start),
      endsAt: isoIn(end),
      round: { ...round, id: title, title },
    });
    renderApp({
      user: admin,
      handlers: {
        'GET /v1/agenda': ({ query }) => ({
          body: {
            items:
              query.get('date') === yesterday
                ? [item('Madrugada', yesterday, -2, 1), item('Antiga', yesterday, -5, -3)]
                : [item('Noite', today, 2, 3)],
          },
        }),
      },
    });
    expect(await screen.findByText('Madrugada')).toBeVisible();
    expect(screen.getByText('Noite')).toBeVisible();
    expect(screen.queryByText('Antiga')).not.toBeInTheDocument();
    expect(screen.getByText('Atrasada')).toBeVisible();
    expect(await screen.findAllByText(/Bruno Lima/)).toHaveLength(2);
  });
});

describe('rondas', () => {
  const handlers = {
    'GET /v1/rounds': () => ({ body: { rounds: [round], nextCursor: null } }),
    'GET /v1/rounds/r1': () => ({ body: round }),
  };

  it('cria uma ronda com um ponto marcado no mapa', async () => {
    const app = renderApp({
      user: admin,
      path: '/rondas/nova',
      handlers: { ...handlers, 'POST /v1/rounds': () => ({ status: 201, body: round }) },
    });
    await app.user.click(await screen.findByRole('button', { name: 'Criar ronda' }));
    expect(screen.getByText('Dê um título para a ronda.')).toBeVisible();

    await app.user.type(screen.getByLabelText(/título/i), 'Ronda do pátio');
    await app.user.click(screen.getByLabelText(/vigilante/i));
    await app.user.click(await screen.findByRole('option', { name: 'Bruno Lima' }));
    await app.user.click(screen.getByRole('button', { name: 'clique no mapa' }));
    await app.user.click(screen.getByRole('button', { name: 'Criar ronda' }));

    expect(await screen.findByRole('heading', { name: 'Rondas' })).toBeVisible();
    expect(app.sent('POST /v1/rounds')).toEqual([
      expect.objectContaining({
        title: 'Ronda do pátio',
        guardId: guard.id,
        checkpoints: [{ latitude: -22.5, longitude: -47.4, radiusMeters: 30 }],
      }),
    ]);
  });

  it('ao editar, envia só o que mudou e mantém o que foi digitado se a API recusar', async () => {
    const app = renderApp({
      user: admin,
      path: '/rondas/r1',
      handlers: {
        ...handlers,
        'PATCH /v1/rounds/r1': () => failure(422, 'INVALID_TITLE', 'Título recusado.'),
      },
    });
    const title = await screen.findByLabelText(/título/i);
    fireEvent.change(title, { target: { value: 'Outro' } });
    await app.user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Título recusado.')).toBeVisible();
    expect(title).toHaveValue('Outro');
    expect(app.sent('PATCH /v1/rounds/r1')).toEqual([{ title: 'Outro' }]);
  });

  it('cancela só depois de confirmar', async () => {
    const app = renderApp({
      user: admin,
      path: '/rondas',
      handlers: { ...handlers, 'DELETE /v1/rounds/r1': () => ({ status: 204 }) },
    });
    await app.user.click(await screen.findByRole('button', { name: 'Cancelar Galpão' }));
    expect(app.sent('DELETE /v1/rounds/r1')).toHaveLength(0);
    const dialog = await screen.findByRole('dialog');
    await app.user.click(within(dialog).getByRole('button', { name: 'Cancelar ronda' }));
    await waitFor(() => expect(app.sent('DELETE /v1/rounds/r1')).toHaveLength(1));
  });
});

describe('relatórios', () => {
  it('mostra o resumo e cada dia do período', async () => {
    const occurrence = { plannedStart: isoIn(-3), plannedEnd: isoIn(-1), execution: null };
    const app = renderApp({
      user: admin,
      path: '/relatorios',
      handlers: {
        'GET /v1/rounds': ({ query }) => ({
          body: { rounds: query.get('status') === 'active' ? [round] : [], nextCursor: null },
        }),
        'GET /v1/rounds/r1/report': () => ({
          body: {
            round,
            occurrences: [{ ...occurrence, date: '2026-12-21', status: 'missed' }],
            summary: { planned: 4, executed: 3, missed: 1, averageCoveragePercent: 87 },
          },
        }),
      },
    });
    await app.user.click(await screen.findByLabelText('Ronda'));
    await app.user.click(await screen.findByRole('option', { name: /Galpão/ }));
    expect(await screen.findByText('87%')).toBeVisible();
    expect(screen.getByText('21/12/2026')).toBeVisible();
    expect(screen.getByText('Não feita')).toBeVisible();
  });
});

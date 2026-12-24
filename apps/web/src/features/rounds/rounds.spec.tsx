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
  it('mostra uma vez só a ronda de ontem que ainda não terminou', async () => {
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
        // A API já inclui no dia a ronda que veio da noite anterior.
        'GET /v1/agenda': ({ query }) => ({
          body: {
            items: [
              item('Madrugada', yesterday, -2, 1),
              ...(query.get('date') === today ? [item('Noite', today, 2, 3)] : []),
            ],
          },
        }),
        'GET /v1/executions': ({ query }) => ({
          body: {
            executions:
              query.get('from') === yesterday
                ? [{ id: 'e1', roundId: 'Madrugada', date: yesterday, status: 'in_progress' }]
                : [],
            nextCursor: null,
          },
        }),
      },
    });
    expect(await screen.findByText('Madrugada')).toBeVisible();
    expect(screen.getByText('Noite')).toBeVisible();
    expect(screen.getByText('Em andamento')).toBeVisible();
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

describe('QR code dos pontos', () => {
  const second = { ...round.checkpoints[0]!, id: 'c2', name: 'Doca' };
  const issued = (checkpointId: string, code: string) => ({
    checkpointId,
    code,
    issuedAt: '2026-12-24T12:00:00.000Z',
  });

  function openCodes(codes: ReturnType<typeof issued>[]) {
    const issue = (id: string) => () => {
      const code = issued(id, `oberon:novo-${id}`);
      codes = [...codes.filter((c) => c.checkpointId !== id), code];
      return { status: 201, body: code };
    };
    return renderApp({
      user: { ...admin, role: 'supervisor' },
      path: '/rondas/r1/qr-codes',
      handlers: {
        'GET /v1/rounds/r1': () => ({
          body: { ...round, checkpoints: [...round.checkpoints, second] },
        }),
        'GET /v1/rounds/r1/qr-codes': () => ({ body: { codes } }),
        'POST /v1/rounds/r1/checkpoints/c1/qr-code': issue('c1'),
        'POST /v1/rounds/r1/checkpoints/c2/qr-code': issue('c2'),
      },
    });
  }

  it('gera o código de um ponto específico', async () => {
    const app = openCodes([]);
    await app.user.click(await screen.findByRole('button', { name: 'Gerar QR code de Doca' }));
    expect(await screen.findByRole('img', { name: 'QR code de Doca' })).toBeVisible();
    expect(screen.queryByRole('img', { name: 'QR code de Portaria' })).not.toBeInTheDocument();
  });

  it('gera de uma vez só os que faltam', async () => {
    const app = openCodes([issued('c1', 'oberon:atual')]);
    await app.user.click(await screen.findByRole('button', { name: 'Gerar os que faltam' }));
    expect(await screen.findByRole('img', { name: 'QR code de Doca' })).toBeVisible();
    expect(app.sent('POST /v1/rounds/r1/checkpoints/c1/qr-code')).toHaveLength(0);
  });

  it('troca um código só depois de avisar que o impresso deixa de valer', async () => {
    const app = openCodes([issued('c1', 'oberon:atual')]);
    await app.user.click(await screen.findByRole('button', { name: 'Trocar QR code de Portaria' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent(/deixa de valer/);
    expect(app.sent('POST /v1/rounds/r1/checkpoints/c1/qr-code')).toHaveLength(0);
    await app.user.click(within(dialog).getByRole('button', { name: 'Trocar' }));
    await waitFor(() =>
      expect(app.sent('POST /v1/rounds/r1/checkpoints/c1/qr-code')).toHaveLength(1),
    );
  });
});

describe('execução', () => {
  const visit = (id: string, visitMethod: 'gps' | 'manual' | null) => ({
    ...round.checkpoints[0]!,
    id,
    name: id,
    visitMethod,
    visitedAt: visitMethod && '2026-12-24T12:05:00.000Z',
  });
  const execution = (startedAt: string) => ({
    id: 'e1',
    roundTitle: 'Galpão',
    guardId: guard.id,
    date: '2026-12-24',
    timeZone: 'America/Sao_Paulo',
    status: 'finished',
    startedAt,
    receivedAt: startedAt,
    finishedAt: startedAt,
    durationSeconds: 60,
    visitedCount: 2,
    manualCount: 1,
    checkpoints: [visit('Portaria', 'gps'), visit('Doca', 'manual'), visit('Pátio', null)],
  });
  const open = (startedAt: string) =>
    renderApp({
      user: admin,
      path: '/execucoes/e1',
      handlers: {
        'GET /v1/executions/e1/track': () => ({
          body: { execution: execution(startedAt), points: [] },
        }),
      },
    });

  it('diferencia a visita pelo GPS do registro manual', async () => {
    open(isoIn(-1));
    expect(await screen.findByText('Visitado às 09:05')).toBeVisible();
    expect(screen.getByText('Registro manual às 09:05, pelo QR code')).toBeVisible();
    expect(screen.getByText('Não visitado')).toBeVisible();
    expect(screen.getByText(/nenhuma localização recebida/i)).toBeVisible();
  });

  it('explica quando o trajeto já foi apagado pelo prazo', async () => {
    open(isoIn(-24 * 91));
    expect(await screen.findByText(/apagado depois de 90 dias/)).toBeVisible();
  });
});

describe('relatórios', () => {
  it('mostra o resumo e cada dia do período', async () => {
    const occurrence = { plannedStart: isoIn(-3), plannedEnd: isoIn(-1), execution: null };
    const execution = {
      id: 'e1',
      startedAt: isoIn(-3),
      finishedAt: isoIn(-1),
      durationSeconds: 7200,
      visitedCount: 5,
      manualCount: 2,
      checkpoints: Array(6).fill(round.checkpoints[0]),
    };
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
            occurrences: [
              { ...occurrence, date: '2026-12-21', status: 'missed' },
              { ...occurrence, date: '2026-12-22', status: 'finished', execution },
            ],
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
    expect(screen.getByText('5 de 6 (2 manuais)')).toBeVisible();
  });
});

import type { AgendaDto } from '@oberon/contracts';
import { Box, Link, Paper, Stack, Typography } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { Link as RouterLink } from 'react-router';
import type { ApiClient } from '../../api/client.js';
import { allExecutions, withQuery } from '../../api/pages.js';
import { useApi, useUser } from '../../auth/session-context.js';
import { Empty, Page, QueryView } from '../../components/page.js';
import { StatusChip } from '../../components/status-chip.js';
import { addDays, formatTime, localToday } from '../../lib/format.js';
import { useUserName } from '../users/use-users.js';
import { type AgendaRow, agendaRows } from './agenda-status.js';

const REFRESH = 30_000;

export function AgendaPage() {
  const api = useApi();
  const user = useUser();
  const nameOf = useUserName();
  const agenda = useQuery({
    queryKey: ['agenda'],
    queryFn: () => loadToday(api),
    refetchInterval: REFRESH,
  });
  return (
    <Page title="Hoje">
      <QueryView query={agenda}>
        {(rows) =>
          rows.length === 0 ? (
            <Empty>Nenhuma ronda para hoje.</Empty>
          ) : (
            <Paper>
              {rows.map((row) => (
                <Row
                  key={`${row.item.round.id} ${row.item.date}`}
                  row={row}
                  guardName={user.role === 'guard' ? '' : nameOf(row.item.round.guardId)}
                />
              ))}
            </Paper>
          )
        }
      </QueryView>
    </Page>
  );
}

/** O dia de hoje e as rondas que começaram ontem e atravessam a meia-noite. */
async function loadToday(api: ApiClient): Promise<AgendaRow[]> {
  const today = localToday();
  const yesterday = addDays(today, -1);
  const agendaOf = (date: string) => api.get<AgendaDto>(withQuery('/v1/agenda', { date }));
  const [before, current, executions] = await Promise.all([
    agendaOf(yesterday),
    agendaOf(today),
    allExecutions(api, { from: yesterday, to: today }),
  ]);
  const now = new Date();
  const items = [
    ...before.items.filter((item) => new Date(item.endsAt) > now),
    ...current.items,
  ].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  return agendaRows(items, executions, now);
}

function Row({
  row: { item, execution, status },
  guardName,
}: {
  row: AgendaRow;
  guardName: string;
}) {
  const { round } = item;
  const time = (instant: string) => formatTime(instant, round.schedule.timeZone);
  return (
    <Stack
      direction="row"
      sx={{
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 2,
        p: 2,
        '& + &': { borderTop: 1, borderColor: 'divider' },
      }}
    >
      <Box sx={{ width: 64, fontVariantNumeric: 'tabular-nums' }}>
        <Typography sx={{ fontWeight: 500 }}>{time(item.startsAt)}</Typography>
        <Typography variant="body2" color="textSecondary">
          {time(item.endsAt)}
        </Typography>
      </Box>
      <Box sx={{ flex: '1 1 160px', minWidth: 0 }}>
        {execution ? (
          <Link component={RouterLink} to={`/execucoes/${execution.id}`} sx={{ fontWeight: 500 }}>
            {round.title}
          </Link>
        ) : (
          <Typography sx={{ fontWeight: 500 }}>{round.title}</Typography>
        )}
        <Typography variant="body2" color="textSecondary">
          {[
            guardName,
            execution
              ? `${execution.visitedCount} de ${round.checkpoints.length} pontos visitados`
              : `${round.checkpoints.length} ${round.checkpoints.length === 1 ? 'ponto' : 'pontos'}`,
          ]
            .filter(Boolean)
            .join(', ')}
        </Typography>
      </Box>
      <StatusChip status={status} />
    </Stack>
  );
}

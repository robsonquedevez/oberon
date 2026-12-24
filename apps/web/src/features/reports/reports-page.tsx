import type { ExecutionDto, RoundReportDto } from '@oberon/contracts';
import {
  Box,
  Link,
  MenuItem,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link as RouterLink, useSearchParams } from 'react-router';
import { withQuery } from '../../api/pages.js';
import { useApi } from '../../auth/session-context.js';
import { Empty, ErrorAlert, Page, QueryView } from '../../components/page.js';
import { StatusChip } from '../../components/status-chip.js';
import { addDays, formatDate, formatDuration, formatTime, localToday } from '../../lib/format.js';
import { useRounds } from '../rounds/use-rounds.js';

export function ReportsPage() {
  const api = useApi();
  const active = useRounds('active');
  const cancelled = useRounds('cancelled');
  const rounds = [...(active.data ?? []), ...(cancelled.data ?? [])];

  // A escolha fica no endereço, para voltar de uma execução ou compartilhar o link.
  const [params, setParams] = useSearchParams();
  const today = localToday();
  const roundId = params.get('ronda') ?? '';
  const from = params.get('de') ?? addDays(today, -29);
  const to = params.get('ate') ?? today;
  const set = (name: string, value: string) =>
    setParams(
      (current) => {
        current.set(name, value);
        return current;
      },
      { replace: true },
    );

  const report = useQuery({
    queryKey: ['report', roundId, from, to],
    queryFn: () =>
      api.get<RoundReportDto>(
        withQuery(`/v1/rounds/${encodeURIComponent(roundId)}/report`, { from, to }),
      ),
    enabled: roundId !== '' && from !== '' && to !== '',
    placeholderData: keepPreviousData,
  });

  return (
    <Page title="Relatórios">
      <Box sx={{ display: 'grid', gap: 2 }}>
        <Box
          sx={{
            display: 'grid',
            gap: 2,
            gridTemplateColumns: { xs: '1fr 1fr', sm: '2fr 1fr 1fr' },
          }}
        >
          <TextField
            label="Ronda"
            select
            sx={{ gridColumn: { xs: '1 / -1', sm: 'auto' } }}
            value={rounds.some((r) => r.id === roundId) ? roundId : ''}
            onChange={(e) => set('ronda', e.target.value)}
          >
            {rounds.map((round) => (
              <MenuItem key={round.id} value={round.id}>
                {round.title}
                {round.status === 'cancelled' && ' (cancelada)'}
              </MenuItem>
            ))}
          </TextField>
          <DateField label="De" value={from} onChange={(value) => set('de', value)} />
          <DateField label="Até" value={to} onChange={(value) => set('ate', value)} />
        </Box>
        <ErrorAlert error={active.error ?? cancelled.error} />
        {roundId ? (
          <QueryView query={report}>{(data) => <Report report={data} />}</QueryView>
        ) : (
          <Empty>Escolha uma ronda para ver o que foi feito no período.</Empty>
        )}
      </Box>
    </Page>
  );
}

function DateField(props: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <TextField
      label={props.label}
      type="date"
      slotProps={{ inputLabel: { shrink: true } }}
      value={props.value}
      onChange={(e) => props.onChange(e.target.value)}
    />
  );
}

function visitedText({ visitedCount, manualCount, checkpoints }: ExecutionDto): string {
  const visited = `${visitedCount} de ${checkpoints.length}`;
  if (manualCount === 0) return visited;
  return `${visited} (${manualCount} ${manualCount === 1 ? 'manual' : 'manuais'})`;
}

function Report({ report: { round, summary, occurrences } }: { report: RoundReportDto }) {
  const time = (instant: string) => formatTime(instant, round.schedule.timeZone);
  const figures = [
    ['Previstas', summary.planned],
    ['Feitas', summary.executed],
    ['Não feitas', summary.missed],
    [
      'Média de pontos visitados',
      summary.averageCoveragePercent === null ? '–' : `${summary.averageCoveragePercent}%`,
    ],
  ];
  if (occurrences.length === 0) return <Empty>Esta ronda não teve datas nesse período.</Empty>;
  return (
    <>
      <Box
        component="dl"
        sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 5, rowGap: 2, m: 0, my: 1 }}
      >
        {figures.map(([label, value]) => (
          <Box key={label} sx={{ display: 'flex', flexDirection: 'column-reverse' }}>
            <Typography component="dt" variant="body2" color="textSecondary">
              {label}
            </Typography>
            <Typography component="dd" variant="h1" sx={{ m: 0 }}>
              {value}
            </Typography>
          </Box>
        ))}
      </Box>
      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Data</TableCell>
              <TableCell>Previsto</TableCell>
              <TableCell>Realizado</TableCell>
              <TableCell>Duração</TableCell>
              <TableCell>Pontos</TableCell>
              <TableCell>Situação</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {occurrences.map(({ date, plannedStart, plannedEnd, status, execution }) => (
              <TableRow key={date} sx={{ height: 44 }}>
                <TableCell>
                  {execution ? (
                    <Link component={RouterLink} to={`/execucoes/${execution.id}`}>
                      {formatDate(date)}
                    </Link>
                  ) : (
                    formatDate(date)
                  )}
                </TableCell>
                <TableCell>
                  {time(plannedStart)} às {time(plannedEnd)}
                </TableCell>
                <TableCell>
                  {execution
                    ? `${time(execution.startedAt)} às ${
                        execution.finishedAt ? time(execution.finishedAt) : '–'
                      }`
                    : '–'}
                </TableCell>
                <TableCell>{formatDuration(execution?.durationSeconds ?? null)}</TableCell>
                <TableCell>{execution ? visitedText(execution) : '–'}</TableCell>
                <TableCell>
                  <StatusChip status={status} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </>
  );
}

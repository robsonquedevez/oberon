import { type ExecutionDto, TRACK_RETENTION_DAYS, type TrackDto } from '@oberon/contracts';
import { Alert, Box, List, ListItem, ListItemText, Paper, Stack, Typography } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { CircleMarker, Polyline, Tooltip } from 'react-leaflet';
import { useParams } from 'react-router';
import { useApi } from '../../auth/session-context.js';
import { type Pin, RoundMap } from '../../components/map.js';
import { Page, QueryView } from '../../components/page.js';
import { StatusChip } from '../../components/status-chip.js';
import { formatDate, formatDuration, formatTime } from '../../lib/format.js';
import { useUserName } from '../users/use-users.js';

export default function ExecutionPage() {
  const { id = '' } = useParams();
  const api = useApi();
  const track = useQuery({
    queryKey: ['track', id],
    queryFn: () => api.get<TrackDto>(`/v1/executions/${encodeURIComponent(id)}/track`),
    refetchInterval: (query) =>
      query.state.data?.execution.status === 'in_progress' ? 30_000 : false,
  });
  return <QueryView query={track}>{(data) => <Execution {...data} />}</QueryView>;
}

const LATE_DELIVERY = 5 * 60 * 1000;

function Execution({ execution, points }: TrackDto) {
  const nameOf = useUserName();
  const time = (instant: string) => formatTime(instant, execution.timeZone);
  const guardName = nameOf(execution.guardId);
  const line = points.map((p): [number, number] => [p.latitude, p.longitude]);
  const mocked = points.filter((p) => p.mocked).length;
  const wasDeliveredLate =
    Date.parse(execution.receivedAt) - Date.parse(execution.startedAt) > LATE_DELIVERY;

  return (
    <Page title={execution.roundTitle} action={<StatusChip status={execution.status} />}>
      <Stack sx={{ gap: 2 }}>
        <Typography>
          {formatDate(execution.date)}
          {guardName && `, ${guardName}`}
          <br />
          {summaryOf(execution)}
        </Typography>
        {mocked > 0 && (
          <Alert severity="warning">
            O celular informou localização simulada em {mocked} de {points.length} registros.
          </Alert>
        )}
        {wasDeliveredLate && (
          <Alert severity="info">
            O celular estava sem conexão: o início só chegou ao servidor às{' '}
            {time(execution.receivedAt)}.
          </Alert>
        )}
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '1fr 300px' } }}>
          <RoundMap
            label="Trajeto da ronda"
            height={520}
            extraBounds={points}
            pins={execution.checkpoints.map((c) => ({
              ...c,
              key: c.id,
              ...toneOf(c, execution.status),
            }))}
          >
            <Polyline positions={line} pathOptions={{ color: '#f28c00', weight: 4 }} />
            {line[0] && <End at={line[0]} label="Primeira localização" />}
            {line.length > 1 && <End at={line.at(-1)!} label="Última localização" />}
          </RoundMap>
          <Paper sx={{ alignSelf: 'start' }}>
            <List>
              {execution.checkpoints.map((checkpoint, index) => (
                <ListItem key={checkpoint.id}>
                  <ListItemText
                    primary={`${index + 1}. ${checkpoint.name}`}
                    secondary={visitText(checkpoint, execution.timeZone)}
                  />
                </ListItem>
              ))}
            </List>
          </Paper>
        </Box>
        {points.length === 0 && (
          <Alert severity="info">
            {isExpired(execution)
              ? `O trajeto é apagado depois de ${TRACK_RETENTION_DAYS} dias. As visitas aos pontos continuam registradas.`
              : 'Nenhuma localização recebida para esta ronda.'}
          </Alert>
        )}
      </Stack>
    </Page>
  );
}

type Visit = ExecutionDto['checkpoints'][number];

function toneOf(visit: Visit, status: ExecutionDto['status']): Pick<Pin, 'tone'> {
  if (visit.visitMethod === 'manual') return { tone: 'manual' };
  if (visit.visitedAt) return { tone: 'visited' };
  return status === 'in_progress' ? {} : { tone: 'missed' };
}

function visitText({ visitedAt, visitMethod }: Visit, timeZone: string): string {
  if (!visitedAt) return 'Não visitado';
  const at = formatTime(visitedAt, timeZone);
  return visitMethod === 'manual' ? `Registro manual às ${at}, pelo QR code` : `Visitado às ${at}`;
}

const isExpired = ({ startedAt }: ExecutionDto) =>
  Date.now() - Date.parse(startedAt) > TRACK_RETENTION_DAYS * 86_400_000;

function summaryOf(execution: ExecutionDto): string {
  const time = (instant: string) => formatTime(instant, execution.timeZone);
  const visited = `${execution.visitedCount} de ${execution.checkpoints.length} pontos visitados`;
  if (!execution.finishedAt) return `Iniciada às ${time(execution.startedAt)}, ${visited}`;
  const duration = formatDuration(execution.durationSeconds);
  return `Das ${time(execution.startedAt)} às ${time(execution.finishedAt)} (${duration}), ${visited}`;
}

function End({ at, label }: { at: [number, number]; label: string }) {
  return (
    <CircleMarker
      center={at}
      radius={6}
      pathOptions={{ color: '#fff', weight: 2, fillColor: '#f28c00', fillOpacity: 1 }}
    >
      <Tooltip>{label}</Tooltip>
    </CircleMarker>
  );
}

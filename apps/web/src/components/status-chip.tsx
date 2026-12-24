import type { RoundReportDto } from '@oberon/contracts';
import { Chip } from '@mui/material';
import type { AgendaStatus } from '../features/agenda/agenda-status.js';

type Status = AgendaStatus | RoundReportDto['occurrences'][number]['status'];

const looks: Record<
  Status,
  { label: string; color: 'default' | 'primary' | 'success' | 'warning' | 'error' }
> = {
  scheduled: { label: 'Agendada', color: 'default' },
  pending: { label: 'Pendente', color: 'default' },
  late: { label: 'Atrasada', color: 'warning' },
  missed: { label: 'Não feita', color: 'error' },
  in_progress: { label: 'Em andamento', color: 'primary' },
  finished: { label: 'Encerrada', color: 'success' },
  unfinished: { label: 'Não encerrada', color: 'warning' },
};

export function StatusChip({ status }: { status: Status }) {
  return <Chip size="small" {...looks[status]} />;
}

import type { RoundDto } from '@oberon/contracts';
import type { Round } from '../../domain/round.js';

export function presentRound(round: Round): RoundDto {
  return {
    id: round.id,
    title: round.title,
    guardId: round.guardId,
    status: round.status,
    checkpoints: round.checkpoints.map((c) => ({ ...c })),
    schedule: { ...round.schedule.props, weekdays: [...round.schedule.props.weekdays] },
    createdAt: round.createdAt.toISOString(),
  };
}

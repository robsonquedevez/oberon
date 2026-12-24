import type { User } from '../../identity/domain/user.js';
import type { Clock } from '../../shared/application/ports.js';
import { addDays, type LocalDate, localDateAt } from '../domain/calendar.js';
import type { Round, RoundStatus } from '../domain/round.js';
import type { Occurrence } from '../domain/schedule.js';
import { roundNotFound } from './errors.js';
import type { RoundStore } from './ports.js';

export class GetRound {
  constructor(private readonly store: RoundStore) {}

  async execute(actor: User, roundId: string): Promise<Round> {
    const round = await this.store.run(actor.companyId, ({ rounds }) => rounds.findById(roundId));
    const visible = round && (actor.can('rounds:manage') || round.guardId === actor.id);
    if (!visible) throw roundNotFound();
    return round;
  }
}

export class ListRounds {
  constructor(private readonly store: RoundStore) {}

  async execute(
    actor: User,
    query: { guardId: string | null; status: RoundStatus; limit: number; cursor: string | null },
  ): Promise<{ rounds: Round[]; nextCursor: string | null }> {
    // Pede uma a mais para saber se existe próxima página.
    const found = await this.store.run(actor.companyId, ({ rounds }) =>
      rounds.list({
        guardId: visibleGuard(actor, query.guardId),
        status: query.status,
        limit: query.limit + 1,
        after: query.cursor,
      }),
    );
    const rounds = found.slice(0, query.limit);
    return { rounds, nextCursor: found.length > query.limit ? (rounds.at(-1)?.id ?? null) : null };
  }
}

export interface AgendaItem {
  round: Round;
  occurrence: Occurrence;
}

/** Rondas que acontecem em um dia, incluindo a da noite anterior que ainda não terminou. */
export class DayAgenda {
  constructor(
    private readonly store: RoundStore,
    private readonly clock: Clock,
  ) {}

  /** Sem data, usa o dia de hoje no fuso de cada ronda. */
  async execute(
    actor: User,
    query: { date: LocalDate | null; guardId: string | null },
  ): Promise<AgendaItem[]> {
    const now = this.clock.now();
    const reference = query.date ?? localDateAt(now, 'UTC');
    const candidates = await this.store.run(actor.companyId, ({ rounds }) =>
      rounds.activeBetween({
        guardId: visibleGuard(actor, query.guardId),
        from: addDays(reference, -2),
        until: addDays(reference, 1),
      }),
    );
    return candidates
      .flatMap((round) => {
        const day = query.date ?? localDateAt(now, round.schedule.props.timeZone);
        return round.schedule.occurrencesTouching(day).map((occurrence) => ({ round, occurrence }));
      })
      .sort((a, b) => a.occurrence.startsAt.getTime() - b.occurrence.startsAt.getTime());
  }
}

/** Quem não gerencia rondas enxerga somente as próprias, qualquer que seja o filtro pedido. */
function visibleGuard(actor: User, requested: string | null): string | null {
  return actor.can('rounds:manage') ? requested : actor.id;
}

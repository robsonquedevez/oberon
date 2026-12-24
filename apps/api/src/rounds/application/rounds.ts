import { Auditor } from '../../shared/application/auditor.js';
import type { Clock, IdGenerator } from '../../shared/application/ports.js';
import { IssueCheckpointCode, ListCheckpointCodes } from './checkpoint-codes.js';
import { CancelRound, CreateRound, UpdateRound } from './manage-rounds.js';
import type { CodeGenerator, RoundAuditAction, RoundStore } from './ports.js';
import { DayAgenda, GetRound, ListRounds } from './query-rounds.js';

export function createRounds(d: {
  store: RoundStore;
  clock: Clock;
  ids: IdGenerator;
  codes: CodeGenerator;
}) {
  const auditor = new Auditor<RoundAuditAction>(d.ids, d.clock);
  return {
    create: new CreateRound(d.store, auditor, d.ids, d.clock),
    update: new UpdateRound(d.store, auditor, d.ids, d.clock),
    cancel: new CancelRound(d.store, auditor, d.clock),
    get: new GetRound(d.store),
    list: new ListRounds(d.store),
    issueCode: new IssueCheckpointCode(d.store, auditor, d.codes, d.clock),
    listCodes: new ListCheckpointCodes(d.store),
    agenda: new DayAgenda(d.store, d.clock),
  };
}

export type Rounds = ReturnType<typeof createRounds>;

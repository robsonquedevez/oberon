import type { Clock } from '../../shared/application/ports.js';
import type { ExecutionStore } from './ports.js';
import { GetTrack, ListExecutions, RoundReport } from './query-executions.js';
import { ConfirmByCode, FinishExecution, RecordTrack, StartExecution } from './run-round.js';

export function createExecutions(d: { store: ExecutionStore; clock: Clock }) {
  return {
    start: new StartExecution(d.store, d.clock),
    record: new RecordTrack(d.store, d.clock),
    confirmByCode: new ConfirmByCode(d.store, d.clock),
    finish: new FinishExecution(d.store, d.clock),
    list: new ListExecutions(d.store),
    track: new GetTrack(d.store),
    report: new RoundReport(d.store, d.clock),
  };
}

export type Executions = ReturnType<typeof createExecutions>;

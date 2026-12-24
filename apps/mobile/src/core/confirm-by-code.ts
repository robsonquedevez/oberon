import { QR_CODE_PREFIX } from '@oberon/contracts';
import type { Journal } from './journal';
import type { Synchronizer } from './synchronizer';

export type ScanResult =
  /** `checkpoint` é null se o ponto já estava confirmado. */
  | { result: 'confirmed'; checkpoint: string | null }
  | { result: 'refused'; reason: string }
  /** Sem internet: só o servidor sabe de qual ponto é o código. */
  | { result: 'stored' };

export async function confirmByCode(
  journal: Journal,
  synchronizer: Synchronizer,
  { executionId, code, now }: { executionId: string; code: string; now: Date },
): Promise<ScanResult> {
  if (!code.startsWith(QR_CODE_PREFIX)) {
    return { result: 'refused', reason: 'Este QR code não é de um ponto de ronda.' };
  }
  const before = await visitedIds(journal, executionId);
  await journal.addScan(executionId, code, now);
  const execution = await journal.find(executionId);
  if (execution) await synchronizer.run(execution.guardId);

  const after = await journal.find(executionId);
  if (after?.refusal) return { result: 'refused', reason: after.refusal };
  const scan = (await journal.scans(executionId)).find((s) => s.code === code);
  if (scan?.refusal) return { result: 'refused', reason: scan.refusal };
  if (scan) return { result: 'stored' };
  const confirmed = after?.execution?.checkpoints.find(
    (c) => c.visitMethod === 'manual' && !before.has(c.id),
  );
  return { result: 'confirmed', checkpoint: confirmed?.name ?? null };
}

async function visitedIds(journal: Journal, executionId: string): Promise<Set<string>> {
  const execution = await journal.find(executionId);
  const visited = execution?.execution?.checkpoints.filter((c) => c.visitedAt) ?? [];
  return new Set([...visited.map((c) => c.id), ...Object.keys(await journal.visits(executionId))]);
}

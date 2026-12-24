import { useCallback, useSyncExternalStore } from 'react';
import { journal, synchronizer } from '../device/services';
import { useJournal } from './hooks';
import { Text } from './kit';

/** Tranquiliza quem está sem sinal: nada se perde. */
export function SyncLine({ guardId }: { guardId: string }) {
  const unsent = useJournal(useCallback(() => journal.hasUnsent(guardId), [guardId]));
  const problem = useSyncExternalStore(synchronizer.subscribe, () => synchronizer.problem);
  if (!unsent) return null;
  return (
    <Text variant="small" color="muted">
      {problem
        ? `Guardado no celular. O envio será refeito sozinho. ${problem}`
        : 'Guardado no celular, enviando…'}
    </Text>
  );
}

import { formatTime } from '@oberon/client';
import { EARLY_START_MINUTES } from '@oberon/contracts';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { canStart, directionTo, mergeVisits, type Visit } from '../../../core/progress';
import type { TodayRow } from '../../../core/today';
import { openMap } from '../../../device/open-map';
import { beginRound, continueHere, finishRound, LocationProblem } from '../../../device/rounds';
import { journal } from '../../../device/services';
import { useAction, useJournal, useLatestReading, useUser } from '../../../ui/hooks';
import { Button, Card, Loading, Notice, Screen, Text } from '../../../ui/kit';
import { Status } from '../../../ui/status';
import { SyncLine } from '../../../ui/sync-line';
import { useToday } from '../../../ui/today-provider';

export default function RoundScreen() {
  const { roundId, date } = useLocalSearchParams<{ roundId: string; date: string }>();
  const user = useUser();
  const { rows } = useToday();
  if (!rows || !user) return <Loading />;
  const row = rows.find(({ item }) => item.round.id === roundId && item.date === date);
  if (!row) {
    return (
      <Screen>
        <Text>Esta ronda não está mais na sua lista de hoje.</Text>
      </Screen>
    );
  }
  return <Round row={row} guardId={user.id} />;
}

function Round({ row, guardId }: { row: TodayRow; guardId: string }) {
  const { item, status, execution, local } = row;
  const { round } = item;
  const time = (instant: string) => formatTime(instant, round.schedule.timeZone);
  const localId = local && local.refusal === null ? local.id : null;
  const recorded = useJournal(
    useCallback(
      async () => ({
        visits: localId ? await journal.visits(localId) : {},
        scans: localId ? await journal.scans(localId) : [],
      }),
      [localId],
    ),
  );
  const visits = mergeVisits(item, local?.execution ?? execution, recorded?.visits ?? {});
  const isRunning = status === 'in_progress';
  const refusedScans = recorded?.scans.filter((s) => s.refusal) ?? [];
  const storedScans = recorded?.scans.filter((s) => !s.refusal) ?? [];

  return (
    <Screen
      footer={
        isRunning && localId ? (
          <RunningActions id={localId} missing={visits.filter((v) => !v.visitedAt)} />
        ) : isRunning || status === 'scheduled' || status === 'late' ? (
          <StartActions row={row} guardId={guardId} />
        ) : null
      }
    >
      <Stack.Screen options={{ title: round.title }} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Text color="muted">
          {time(item.startsAt)} às {time(item.endsAt)}
        </Text>
        <Status status={status} />
      </View>
      {local?.refusal ? (
        <Notice color="error">{`O servidor não aceitou a ronda. ${local.refusal}`}</Notice>
      ) : null}
      <Card>
        <Text variant="subtitle">
          {visits.filter((v) => v.visitedAt).length} de {visits.length} pontos visitados
        </Text>
        <SyncLine guardId={guardId} />
        {storedScans.length > 0 ? (
          <Text variant="small" color="muted">
            {storedScans.length === 1
              ? '1 QR code lido, para conferir quando houver internet.'
              : `${storedScans.length} QR codes lidos, para conferir quando houver internet.`}
          </Text>
        ) : null}
        {refusedScans.map((scan) => (
          <Text key={scan.code} variant="small" color="error">
            {`QR code lido às ${time(scan.visitedAt)}: ${scan.refusal}`}
          </Text>
        ))}
      </Card>
      {visits.map((visit) => (
        <Checkpoint key={visit.id} visit={visit} time={time} guiding={isRunning} />
      ))}
    </Screen>
  );
}

function Checkpoint({
  visit,
  time,
  guiding,
}: {
  visit: Visit;
  time: (instant: string) => string;
  guiding: boolean;
}) {
  const here = useLatestReading();
  return (
    <Card>
      <Text variant="strong">{visit.name}</Text>
      {visit.visitedAt ? (
        <Text color="success">
          {visit.visitMethod === 'manual' ? 'Registro manual às ' : 'Visitado às '}
          {time(visit.visitedAt)}
        </Text>
      ) : (
        <>
          <Text color="muted">
            {guiding
              ? here
                ? directionTo(here, visit)
                : 'Procurando sua localização…'
              : 'A visitar'}
          </Text>
          <View style={{ alignItems: 'flex-start' }}>
            <Button label="Ver no mapa" look="outlined" onPress={() => void openMap(visit)} />
          </View>
        </>
      )}
    </Card>
  );
}

function StartActions({ row, guardId }: { row: TodayRow; guardId: string }) {
  const { item, execution } = row;
  const now = useNow();
  const active = useJournal(useCallback(() => journal.active(), []));
  const inProgressElsewhere = execution?.status === 'in_progress' ? execution : null;
  const start = useAction(
    useCallback(
      () =>
        inProgressElsewhere ? continueHere(item, inProgressElsewhere) : beginRound(item, guardId),
      [item, guardId, inProgressElsewhere],
    ),
  );

  if (active) {
    return (
      <Text>
        {active.guardId === guardId
          ? `Encerre a ronda ${active.item.round.title} antes de começar outra.`
          : 'Outro vigilante tem uma ronda em andamento neste celular. Peça que ele entre e a encerre.'}
      </Text>
    );
  }
  if (!inProgressElsewhere && !canStart(item, now)) {
    const opensAt = new Date(Date.parse(item.startsAt) - EARLY_START_MINUTES * 60_000);
    return (
      <Text>
        Você pode começar a partir das{' '}
        {formatTime(opensAt.toISOString(), item.round.schedule.timeZone)}.
      </Text>
    );
  }
  return (
    <>
      {inProgressElsewhere ? (
        <Text>Esta ronda começou em outro celular. Se continuar aqui, encerre por aqui.</Text>
      ) : null}
      {start.error instanceof LocationProblem ? (
        <>
          <Notice color="error">{start.error.message}</Notice>
          {start.error.inSettings ? (
            <Button
              label="Abrir ajustes"
              look="outlined"
              onPress={() => void Linking.openSettings()}
            />
          ) : null}
        </>
      ) : start.message ? (
        <Notice color="error">{start.message}</Notice>
      ) : null}
      <Button
        label={inProgressElsewhere ? 'Continuar neste celular' : 'Começar ronda'}
        busy={start.busy}
        onPress={start.run}
      />
    </>
  );
}

function RunningActions({ id, missing }: { id: string; missing: Visit[] }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const finish = useAction(useCallback(() => finishRound(id), [id]));
  if (confirming) {
    return (
      <>
        <Text>
          {missing.length === 0
            ? 'Todos os pontos foram visitados. Encerrar a ronda?'
            : `${missing.length === 1 ? 'Falta 1 ponto' : `Faltam ${missing.length} pontos`}: ${missing.map((m) => m.name).join(', ')}. Encerrar mesmo assim?`}
        </Text>
        {finish.message ? <Notice color="error">{finish.message}</Notice> : null}
        <Button label="Encerrar" color="error" busy={finish.busy} onPress={finish.run} />
        <Button label="Continuar a ronda" look="text" onPress={() => setConfirming(false)} />
      </>
    );
  }
  return (
    <>
      <Button label="Ler QR code" onPress={() => router.push('/ler-qr-code')} />
      <Button label="Encerrar ronda" look="outlined" onPress={() => setConfirming(true)} />
    </>
  );
}

/** O horário que libera o início pode chegar com a tela aberta. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 10_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

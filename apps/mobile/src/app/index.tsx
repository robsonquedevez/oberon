import { formatTime } from '@oberon/client';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { mergeVisits } from '../core/progress';
import type { TodayRow } from '../core/today';
import { journal, session } from '../device/services';
import { useAction, useJournal, useUser } from '../ui/hooks';
import { Button, Card, Loading, Notice, Screen, Text } from '../ui/kit';
import { Status } from '../ui/status';
import { SyncLine } from '../ui/sync-line';
import { useToday } from '../ui/today-provider';

export default function Home() {
  const user = useUser();
  const { rows, offline, error, refresh } = useToday();
  if (!user) return null;
  const isGuard = user.role === 'guard';

  return (
    <Screen>
      <Text color="muted">Olá, {user.name}.</Text>
      {!isGuard ? (
        <Notice color="muted">
          Este app é para o vigilante fazer a ronda. Para cadastrar rondas e ver os relatórios, use
          o Oberon pelo navegador.
        </Notice>
      ) : (
        <>
          {offline ? (
            <Notice color="warning">
              Sem internet. Você pode fazer a ronda normalmente: tudo fica guardado no celular.
            </Notice>
          ) : null}
          {error ? (
            <>
              <Notice color="error">{error}</Notice>
              <Button label="Tentar de novo" look="outlined" onPress={refresh} />
            </>
          ) : null}
          {!rows && !error ? <Loading /> : null}
          {rows?.length === 0 ? <Text>Nenhuma ronda para hoje.</Text> : null}
          {rows?.map((row) => (
            <RoundCard key={`${row.item.round.id} ${row.item.date}`} row={row} />
          ))}
          <SyncLine guardId={user.id} />
        </>
      )}
      <SignOut guardId={user.id} />
    </Screen>
  );
}

function RoundCard({ row: { item, status, execution, local } }: { row: TodayRow }) {
  const router = useRouter();
  const { round } = item;
  const time = (instant: string) => formatTime(instant, round.schedule.timeZone);
  const localId = local && local.refusal === null ? local.id : null;
  const visited = useJournal(
    useCallback(
      async () =>
        mergeVisits(
          item,
          local?.execution ?? execution,
          localId ? await journal.visits(localId) : {},
        ).filter((c) => c.visitedAt).length,
      [item, execution, local, localId],
    ),
  );
  const started = localId !== null || execution !== null;
  return (
    <Pressable
      role="link"
      aria-label={`${round.title}, ${time(item.startsAt)} às ${time(item.endsAt)}`}
      onPress={() =>
        router.push({
          pathname: '/ronda/[roundId]/[date]',
          params: { roundId: round.id, date: item.date },
        })
      }
    >
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <Text variant="subtitle" style={{ flexShrink: 1 }}>
            {round.title}
          </Text>
          <View>
            <Status status={status} />
          </View>
        </View>
        <Text color="muted">
          {time(item.startsAt)} às {time(item.endsAt)}
          {started && visited !== undefined
            ? `, ${visited} de ${round.checkpoints.length} pontos`
            : `, ${round.checkpoints.length} ${round.checkpoints.length === 1 ? 'ponto' : 'pontos'}`}
        </Text>
      </Card>
    </Pressable>
  );
}

function SignOut({ guardId }: { guardId: string }) {
  const [warning, setWarning] = useState<string | null>(null);
  const [mayInsist, setMayInsist] = useState(false);
  const signOut = useAction(
    useCallback(async () => {
      if ((await journal.active())?.guardId === guardId) {
        setMayInsist(false);
        return setWarning('Encerre a ronda em andamento antes de sair.');
      }
      if (await journal.hasUnsent(guardId)) {
        setMayInsist(true);
        return setWarning(
          'Ainda há dados de ronda para enviar. Se sair agora, eles só serão enviados quando você entrar de novo neste celular.',
        );
      }
      await session.signOut();
    }, [guardId]),
  );
  return (
    <View style={{ gap: 12 }}>
      {warning ? <Notice color="warning">{warning}</Notice> : null}
      {warning && mayInsist ? (
        <Button
          label="Sair mesmo assim"
          look="outlined"
          color="error"
          onPress={() => void session.signOut()}
        />
      ) : (
        <Button label="Sair" look="text" busy={signOut.busy} onPress={signOut.run} />
      )}
    </View>
  );
}

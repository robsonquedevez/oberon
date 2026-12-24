import type { AgendaStatus } from '@oberon/client';
import { View } from 'react-native';
import { Text } from './kit';
import { type Color, useColors } from './theme';

const looks: Record<AgendaStatus, { label: string; color: Color }> = {
  scheduled: { label: 'Agendada', color: 'muted' },
  late: { label: 'Atrasada', color: 'warning' },
  missed: { label: 'Não feita', color: 'error' },
  in_progress: { label: 'Em andamento', color: 'primary' },
  finished: { label: 'Encerrada', color: 'success' },
  unfinished: { label: 'Não encerrada', color: 'warning' },
};

export function Status({ status }: { status: AgendaStatus }) {
  const colors = useColors();
  const { label, color } = looks[status];
  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: colors[color],
        borderRadius: 12,
        paddingHorizontal: 10,
        paddingVertical: 1,
      }}
    >
      <Text variant="small" color={color}>
        {label}
      </Text>
    </View>
  );
}

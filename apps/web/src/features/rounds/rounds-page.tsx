import type { RoundDto } from '@oberon/contracts';
import EventBusyOutlined from '@mui/icons-material/EventBusyOutlined';
import QrCode2Outlined from '@mui/icons-material/QrCode2Outlined';
import { Box, Button, IconButton, Link, Paper, Stack, Tooltip, Typography } from '@mui/material';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { useApi } from '../../auth/session-context.js';
import { ConfirmDialog } from '../../components/confirm-dialog.js';
import { Empty, Page, QueryView } from '../../components/page.js';
import { useUserName } from '../users/use-users.js';
import { describeSchedule } from './schedule-text.js';
import { useRounds } from './use-rounds.js';

export function RoundsPage() {
  const api = useApi();
  const queries = useQueryClient();
  const rounds = useRounds('active');
  const nameOf = useUserName();
  const [cancelling, setCancelling] = useState<RoundDto | null>(null);

  return (
    <Page
      title="Rondas"
      action={
        <Button component={RouterLink} to="/rondas/nova" variant="contained">
          Nova ronda
        </Button>
      }
    >
      <QueryView query={rounds}>
        {(list) =>
          list.length === 0 ? (
            <Empty>Nenhuma ronda ainda. Crie a primeira e marque os pontos no mapa.</Empty>
          ) : (
            <Paper>
              {list.map((round) => (
                <Stack
                  key={round.id}
                  direction="row"
                  sx={{
                    alignItems: 'center',
                    gap: 2,
                    p: 2,
                    '& + &': { borderTop: 1, borderColor: 'divider' },
                  }}
                >
                  <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                    <Link
                      component={RouterLink}
                      to={`/rondas/${round.id}`}
                      sx={{ fontWeight: 500 }}
                    >
                      {round.title}
                    </Link>
                    <Typography variant="body2" color="textSecondary">
                      {describeSchedule(round.schedule)}
                    </Typography>
                    <Typography variant="body2" color="textSecondary">
                      {[nameOf(round.guardId), pointCount(round.checkpoints.length)]
                        .filter(Boolean)
                        .join(', ')}
                    </Typography>
                  </Box>
                  <Tooltip title="QR codes dos pontos">
                    <IconButton
                      component={RouterLink}
                      to={`/rondas/${round.id}/qr-codes`}
                      aria-label={`QR codes de ${round.title}`}
                    >
                      <QrCode2Outlined />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Cancelar ronda">
                    <IconButton
                      aria-label={`Cancelar ${round.title}`}
                      onClick={() => setCancelling(round)}
                    >
                      <EventBusyOutlined />
                    </IconButton>
                  </Tooltip>
                </Stack>
              ))}
            </Paper>
          )
        }
      </QueryView>
      {cancelling && (
        <ConfirmDialog
          title={`Cancelar ${cancelling.title}?`}
          confirmLabel="Cancelar ronda"
          onClose={() => setCancelling(null)}
          onConfirm={async () => {
            await api.delete(`/v1/rounds/${cancelling.id}`);
            await Promise.all([
              queries.invalidateQueries({ queryKey: ['rounds'] }),
              queries.invalidateQueries({ queryKey: ['agenda'] }),
            ]);
          }}
        >
          Ela sai da agenda do vigilante e não volta. O que já foi feito continua nos relatórios.
        </ConfirmDialog>
      )}
    </Page>
  );
}

const pointCount = (count: number) => (count === 1 ? '1 ponto' : `${count} pontos`);

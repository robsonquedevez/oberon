import { Alert, Box, Button, CircularProgress, Stack, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import { errorMessage } from '../api/error-message.js';

/** Para o que só faz sentido na tela. */
export const hiddenOnPaper = { '@media print': { display: 'none' } };

export function Page({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Box>
      <title>{`${title} · Oberon`}</title>
      <Stack
        direction="row"
        sx={{ flexWrap: 'wrap', gap: 2, justifyContent: 'space-between', mb: 3 }}
      >
        <Typography variant="h1">{title}</Typography>
        {action}
      </Stack>
      {children}
    </Box>
  );
}

export function Loading({ fullPage = false }: { fullPage?: boolean }) {
  return (
    <Box sx={{ display: 'grid', placeItems: 'center', minHeight: fullPage ? '100vh' : 160 }}>
      <CircularProgress aria-label="Carregando" />
    </Box>
  );
}

export function ErrorAlert({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  if (!error) return null;
  return (
    <Alert
      severity="error"
      action={
        onRetry && (
          <Button color="inherit" size="small" onClick={onRetry}>
            Tentar de novo
          </Button>
        )
      }
    >
      {typeof error === 'string' ? error : errorMessage(error)}
    </Alert>
  );
}

interface QueryLike<T> {
  data: T | undefined;
  error: unknown;
  refetch: () => unknown;
}

/** Carregando, erro ou conteúdo. Um erro ao atualizar não esconde o que já estava na tela. */
export function QueryView<T>({
  query,
  children,
}: {
  query: QueryLike<T>;
  children: (data: T) => ReactNode;
}) {
  const alert = <ErrorAlert error={query.error} onRetry={() => void query.refetch()} />;
  if (query.data === undefined) return query.error ? alert : <Loading />;
  return (
    <Stack sx={{ gap: 2 }}>
      {alert}
      {children(query.data)}
    </Stack>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <Box
      sx={{
        p: 5,
        border: '1px dashed',
        borderColor: 'divider',
        borderRadius: 1,
        textAlign: 'center',
        color: 'text.secondary',
      }}
    >
      {children}
    </Box>
  );
}

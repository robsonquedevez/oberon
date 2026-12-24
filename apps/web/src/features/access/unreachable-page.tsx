import { Button, Typography } from '@mui/material';
import { useSession } from '../../auth/session-context.js';
import { AccessLayout } from './access-layout.js';

export function UnreachablePage({ message }: { message: string }) {
  const { retry } = useSession();
  return (
    <AccessLayout title="Não foi possível abrir o Oberon" onSubmit={retry}>
      <Typography>{message}</Typography>
      <Button type="submit" variant="contained" size="large">
        Tentar de novo
      </Button>
    </AccessLayout>
  );
}

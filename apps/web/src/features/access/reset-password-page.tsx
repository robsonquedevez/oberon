import { Alert, Button, Link, TextField } from '@mui/material';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { useApi } from '../../auth/session-context.js';
import { ErrorAlert } from '../../components/page.js';
import { AccessLayout } from './access-layout.js';

export function ResetPasswordPage() {
  const api = useApi();
  const [email, setEmail] = useState('');
  const sending = useMutation({
    mutationFn: () => api.postPublic('/v1/password-resets', { email }),
  });
  return (
    <AccessLayout title="Recuperar senha" onSubmit={() => sending.mutate()}>
      <ErrorAlert error={sending.error} />
      {sending.isSuccess ? (
        <Alert severity="success">
          Se houver uma conta com {email}, o link para criar uma nova senha chega em instantes.
        </Alert>
      ) : (
        <>
          <TextField
            label="E-mail"
            type="email"
            required
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Button type="submit" variant="contained" size="large" loading={sending.isPending}>
            Enviar link
          </Button>
        </>
      )}
      <Link component={RouterLink} to="/entrar">
        Voltar para a entrada
      </Link>
    </AccessLayout>
  );
}

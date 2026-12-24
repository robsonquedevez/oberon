import { Alert, Button, Link, TextField } from '@mui/material';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { type Location, Navigate, Link as RouterLink, useLocation } from 'react-router';
import { useSession } from '../../auth/session-context.js';
import { ErrorAlert, Loading } from '../../components/page.js';
import { AccessLayout } from './access-layout.js';

export function SignInPage() {
  const { state, signIn } = useSession();
  const location = useLocation();
  const from = (location.state as { from?: Location } | null)?.from;
  const [credentials, setCredentials] = useState({ email: '', password: '' });
  const entering = useMutation({ mutationFn: signIn });

  if (state.status === 'loading') return <Loading fullPage />;
  if (state.status === 'signed-in') return <Navigate to={from ?? '/'} replace />;
  return (
    <AccessLayout title="Entrar" onSubmit={() => entering.mutate(credentials)}>
      {state.status === 'signed-out' && state.expired && !entering.error && (
        <Alert severity="info">Sua sessão terminou. Entre novamente.</Alert>
      )}
      <ErrorAlert error={entering.error} />
      <TextField
        label="E-mail"
        type="email"
        required
        autoComplete="username"
        autoFocus
        value={credentials.email}
        onChange={(e) => setCredentials({ ...credentials, email: e.target.value })}
      />
      <TextField
        label="Senha"
        type="password"
        required
        autoComplete="current-password"
        value={credentials.password}
        onChange={(e) => setCredentials({ ...credentials, password: e.target.value })}
      />
      <Button type="submit" variant="contained" size="large" loading={entering.isPending}>
        Entrar
      </Button>
      <Link component={RouterLink} to="/recuperar-senha">
        Esqueci minha senha
      </Link>
      <Link component={RouterLink} to="/cadastrar">
        Cadastrar minha empresa
      </Link>
    </AccessLayout>
  );
}

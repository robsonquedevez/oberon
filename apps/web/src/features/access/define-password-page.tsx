import { Alert, Button, Link } from '@mui/material';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router';
import { useApi } from '../../auth/session-context.js';
import { ErrorAlert } from '../../components/page.js';
import { AccessLayout } from './access-layout.js';
import { differs, emptyPassword, PasswordFields } from './password-fields.js';

export function DefinePasswordPage() {
  const api = useApi();
  const location = useLocation();
  const navigate = useNavigate();
  const [token] = useState(() => location.hash.slice(1));
  const [value, setValue] = useState(emptyPassword);
  const [submitted, setSubmitted] = useState(false);
  const saving = useMutation({
    mutationFn: () => api.postPublic('/v1/passwords', { token, password: value.password }),
  });

  // O token vale como uma senha: não fica na barra de endereço nem no histórico.
  useEffect(() => {
    if (location.hash) void navigate(location.pathname, { replace: true });
  }, [location, navigate]);

  const submit = () => {
    setSubmitted(true);
    if (!differs(value)) saving.mutate();
  };

  if (saving.isSuccess) {
    return (
      <AccessLayout title="Tudo certo">
        <Alert severity="success">Senha salva. Agora é só entrar.</Alert>
        <Button component={RouterLink} to="/entrar" variant="contained" size="large">
          Entrar
        </Button>
      </AccessLayout>
    );
  }
  if (!token) {
    return (
      <AccessLayout title="Link incompleto">
        <Alert severity="warning">Abra de novo o link do e-mail ou peça outro.</Alert>
        <Link component={RouterLink} to="/recuperar-senha">
          Pedir outro link
        </Link>
      </AccessLayout>
    );
  }
  return (
    <AccessLayout title="Criar senha" onSubmit={submit}>
      <ErrorAlert error={saving.error} />
      <PasswordFields value={value} onChange={setValue} showMismatch={submitted} />
      <Button type="submit" variant="contained" size="large" loading={saving.isPending}>
        Salvar senha
      </Button>
      {saving.isError && (
        <Link component={RouterLink} to="/recuperar-senha">
          Pedir outro link
        </Link>
      )}
    </AccessLayout>
  );
}

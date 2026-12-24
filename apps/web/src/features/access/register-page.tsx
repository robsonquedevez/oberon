import type { RegisterCompanyInput } from '@oberon/contracts';
import { Alert, Button, Link, TextField } from '@mui/material';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { useApi } from '../../auth/session-context.js';
import { ErrorAlert } from '../../components/page.js';
import { AccessLayout } from './access-layout.js';

const fields = [
  { name: 'companyName', label: 'Nome da empresa', autoComplete: 'organization' },
  { name: 'cnpj', label: 'CNPJ', autoComplete: 'off' },
  { name: 'adminName', label: 'Seu nome', autoComplete: 'name' },
  { name: 'adminEmail', label: 'Seu e-mail', autoComplete: 'email', type: 'email' },
] as const;

export function RegisterPage() {
  const api = useApi();
  const [form, setForm] = useState<RegisterCompanyInput>({
    cnpj: '',
    companyName: '',
    adminName: '',
    adminEmail: '',
  });
  const registering = useMutation({ mutationFn: () => api.postPublic('/v1/companies', form) });

  if (registering.isSuccess) {
    return (
      <AccessLayout title="Confira seu e-mail">
        <Alert severity="success">
          Se os dados estiverem certos, você vai receber em {form.adminEmail} um link para criar sua
          senha.
        </Alert>
        <Link component={RouterLink} to="/entrar">
          Voltar para a entrada
        </Link>
      </AccessLayout>
    );
  }
  return (
    <AccessLayout title="Cadastrar empresa" onSubmit={() => registering.mutate()}>
      <ErrorAlert error={registering.error} />
      {fields.map(({ name, ...field }) => (
        <TextField
          key={name}
          {...field}
          required
          value={form[name]}
          onChange={(e) => setForm({ ...form, [name]: e.target.value })}
        />
      ))}
      <Button type="submit" variant="contained" size="large" loading={registering.isPending}>
        Cadastrar
      </Button>
      <Link component={RouterLink} to="/entrar">
        Já tenho conta
      </Link>
    </AccessLayout>
  );
}

import { Alert, Button, Paper, Stack, TextField, Typography } from '@mui/material';
import { useMutation } from '@tanstack/react-query';
import { type SubmitEvent, useState } from 'react';
import { useApi, useUser } from '../../auth/session-context.js';
import { ErrorAlert, Page } from '../../components/page.js';
import { roleLabels } from '../../lib/labels.js';
import { differs, emptyPassword, PasswordFields } from './password-fields.js';

export function AccountPage() {
  const user = useUser();
  const api = useApi();
  const [currentPassword, setCurrentPassword] = useState('');
  const [value, setValue] = useState(emptyPassword);
  const [submitted, setSubmitted] = useState(false);
  const changing = useMutation({
    mutationFn: () => api.changePassword({ currentPassword, newPassword: value.password }),
    onSuccess: () => {
      setCurrentPassword('');
      setValue(emptyPassword);
      setSubmitted(false);
    },
  });
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (!differs(value)) changing.mutate();
  };
  return (
    <Page title="Minha conta">
      <Stack sx={{ gap: 3, maxWidth: 480 }}>
        <Typography>
          {user.name}, {roleLabels[user.role].toLowerCase()}
          <br />
          {user.email}
        </Typography>
        <Paper component="form" onSubmit={submit} sx={{ p: 3, display: 'grid', gap: 2 }}>
          <Typography variant="h2">Trocar senha</Typography>
          <ErrorAlert error={changing.error} />
          {changing.isSuccess && (
            <Alert severity="success">
              Senha trocada. Os outros aparelhos vão precisar entrar de novo.
            </Alert>
          )}
          <TextField
            label="Senha atual"
            type="password"
            required
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
          <PasswordFields value={value} onChange={setValue} showMismatch={submitted} />
          <Button
            type="submit"
            variant="contained"
            loading={changing.isPending}
            sx={{ justifySelf: 'start' }}
          >
            Trocar senha
          </Button>
        </Paper>
      </Stack>
    </Page>
  );
}

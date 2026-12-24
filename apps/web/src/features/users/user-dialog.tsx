import type { Role, UserDto } from '@oberon/contracts';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
} from '@mui/material';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type SubmitEvent, useState } from 'react';
import { useApi } from '../../auth/session-context.js';
import { ErrorAlert } from '../../components/page.js';
import { roleLabels } from '../../lib/labels.js';

/** Sem `user`, convida alguém novo. */
export function UserDialog({ user, onClose }: { user?: UserDto; onClose: () => void }) {
  const api = useApi();
  const queries = useQueryClient();
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [role, setRole] = useState<Role>(user?.role ?? 'guard');
  const saving = useMutation({
    mutationFn: () =>
      user
        ? api.patch(`/v1/users/${user.id}`, { name, role })
        : api.post('/v1/users', { name, email, role }),
    onSuccess: async () => {
      await queries.invalidateQueries({ queryKey: ['users'] });
      onClose();
    },
  });
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    saving.mutate();
  };
  return (
    <Dialog open onClose={onClose} aria-labelledby="user-title">
      <form onSubmit={submit}>
        <DialogTitle id="user-title">{user ? 'Editar usuário' : 'Convidar usuário'}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          <ErrorAlert error={saving.error} />
          <TextField label="Nome" required value={name} onChange={(e) => setName(e.target.value)} />
          <TextField
            label="E-mail"
            type="email"
            required
            disabled={user !== undefined}
            helperText={user ? '' : 'O convite para criar a senha vai para este endereço.'}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <TextField
            label="Perfil"
            select
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
          >
            {Object.entries(roleLabels).map(([value, label]) => (
              <MenuItem key={value} value={value}>
                {label}
              </MenuItem>
            ))}
          </TextField>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="contained" loading={saving.isPending}>
            {user ? 'Salvar' : 'Enviar convite'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

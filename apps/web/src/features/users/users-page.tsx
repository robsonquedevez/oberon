import type { UserDto } from '@oberon/contracts';
import BlockOutlined from '@mui/icons-material/BlockOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import ForwardToInboxOutlined from '@mui/icons-material/ForwardToInboxOutlined';
import {
  Alert,
  Button,
  IconButton,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
} from '@mui/material';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useApi, useUser } from '../../auth/session-context.js';
import { ConfirmDialog } from '../../components/confirm-dialog.js';
import { ErrorAlert, Page, QueryView } from '../../components/page.js';
import { roleLabels, userStatusLabels } from '../../lib/labels.js';
import { useUsers } from './use-users.js';
import { UserDialog } from './user-dialog.js';

type OpenDialog = { kind: 'invite' } | { kind: 'edit' | 'deactivate'; user: UserDto };

export function UsersPage() {
  const api = useApi();
  const me = useUser();
  const queries = useQueryClient();
  const users = useUsers();
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const resending = useMutation({
    mutationFn: (user: UserDto) => api.postPublic('/v1/password-resets', { email: user.email }),
  });
  const isAdmin = me.role === 'admin';
  const close = () => setDialog(null);

  return (
    <Page
      title="Usuários"
      action={
        isAdmin && (
          <Button variant="contained" onClick={() => setDialog({ kind: 'invite' })}>
            Convidar usuário
          </Button>
        )
      }
    >
      <ErrorAlert error={resending.error} />
      {resending.isSuccess && (
        <Alert severity="success" sx={{ mb: 2 }}>
          Convite reenviado para {resending.variables.email}.
        </Alert>
      )}
      <QueryView query={users}>
        {(list) => (
          <TableContainer component={Paper}>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Nome</TableCell>
                  <TableCell>E-mail</TableCell>
                  <TableCell>Perfil</TableCell>
                  <TableCell>Situação</TableCell>
                  {isAdmin && <TableCell align="right">Ações</TableCell>}
                </TableRow>
              </TableHead>
              <TableBody>
                {list.map((user) => (
                  <TableRow
                    key={user.id}
                    sx={user.status === 'deactivated' ? { '& td': { color: 'text.disabled' } } : {}}
                  >
                    <TableCell>{user.name}</TableCell>
                    <TableCell>{user.email}</TableCell>
                    <TableCell>{roleLabels[user.role]}</TableCell>
                    <TableCell>{userStatusLabels[user.status]}</TableCell>
                    {isAdmin && (
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap', py: 0 }}>
                        {user.status === 'invited' && (
                          <Action
                            label={`Reenviar convite para ${user.name}`}
                            icon={<ForwardToInboxOutlined />}
                            onClick={() => resending.mutate(user)}
                          />
                        )}
                        {user.status !== 'deactivated' && (
                          <>
                            <Action
                              label={`Editar ${user.name}`}
                              icon={<EditOutlined />}
                              onClick={() => setDialog({ kind: 'edit', user })}
                            />
                            <Action
                              label={`Desativar ${user.name}`}
                              icon={<BlockOutlined />}
                              onClick={() => setDialog({ kind: 'deactivate', user })}
                            />
                          </>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </QueryView>
      {dialog?.kind === 'invite' && <UserDialog onClose={close} />}
      {dialog?.kind === 'edit' && <UserDialog user={dialog.user} onClose={close} />}
      {dialog?.kind === 'deactivate' && (
        <ConfirmDialog
          title={`Desativar ${dialog.user.name}?`}
          confirmLabel="Desativar"
          onClose={close}
          onConfirm={async () => {
            await api.delete(`/v1/users/${dialog.user.id}`);
            await queries.invalidateQueries({ queryKey: ['users'] });
          }}
        >
          Essa pessoa perde o acesso na hora. O histórico dela continua nos relatórios.
        </ConfirmDialog>
      )}
    </Page>
  );
}

function Action({
  label,
  icon,
  onClick,
}: {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <Tooltip title={label}>
      <IconButton aria-label={label} onClick={onClick}>
        {icon}
      </IconButton>
    </Tooltip>
  );
}

import type { Role, UserDto } from '@oberon/contracts';

export const roleLabels: Record<Role, string> = {
  admin: 'Administrador',
  supervisor: 'Supervisor',
  guard: 'Vigilante',
};

export const userStatusLabels: Record<UserDto['status'], string> = {
  invited: 'Convite enviado',
  active: 'Ativo',
  deactivated: 'Desativado',
};

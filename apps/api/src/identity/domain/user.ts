import { DomainError } from '../../shared/domain/domain-error.js';
import type { Email } from './email.js';

export const ROLES = ['admin', 'supervisor', 'guard'] as const;
export type Role = (typeof ROLES)[number];
export type UserStatus = 'invited' | 'active' | 'deactivated';
export type Permission = 'users:manage' | 'users:read' | 'rounds:manage';

const PERMISSIONS: Record<Role, readonly Permission[]> = {
  admin: ['users:manage', 'users:read', 'rounds:manage'],
  // Planeja e acompanha as rondas, mas não mexe em contas.
  supervisor: ['users:read', 'rounds:manage'],
  // Vê somente as próprias rondas.
  guard: [],
};

export interface UserProps {
  id: string;
  companyId: string;
  name: string;
  email: string;
  role: Role;
  status: UserStatus;
  passwordHash: string | null;
  createdAt: Date;
}

/** Imutável: cada mudança devolve um novo usuário. */
export class User {
  private constructor(private readonly props: UserProps) {}

  static invite(input: {
    id: string;
    companyId: string;
    name: string;
    email: Email;
    role: Role;
    now: Date;
  }): User {
    return new User({
      id: input.id,
      companyId: input.companyId,
      name: validName(input.name),
      email: input.email.value,
      role: input.role,
      status: 'invited',
      passwordHash: null,
      createdAt: input.now,
    });
  }

  static restore(props: UserProps): User {
    return new User(props);
  }

  get id() {
    return this.props.id;
  }
  get companyId() {
    return this.props.companyId;
  }
  get name() {
    return this.props.name;
  }
  get email() {
    return this.props.email;
  }
  get role() {
    return this.props.role;
  }
  get status() {
    return this.props.status;
  }
  get passwordHash() {
    return this.props.passwordHash;
  }
  get createdAt() {
    return this.props.createdAt;
  }

  get canSignIn(): boolean {
    return this.status === 'active' && this.passwordHash !== null;
  }

  can(permission: Permission): boolean {
    return PERMISSIONS[this.role].includes(permission);
  }

  rename(name: string): User {
    return this.copy({ name: validName(name) });
  }

  withRole(role: Role): User {
    return this.copy({ role });
  }

  withPassword(passwordHash: string): User {
    if (this.status === 'deactivated') {
      throw new DomainError('forbidden', 'USER_DEACTIVATED', 'Este usuário está desativado.');
    }
    return this.copy({ passwordHash, status: 'active' });
  }

  deactivate(): User {
    return this.copy({ status: 'deactivated' });
  }

  private copy(changes: Partial<UserProps>): User {
    return new User({ ...this.props, ...changes });
  }
}

function validName(input: string): string {
  const name = input.trim();
  if (name.length === 0 || name.length > 120) {
    throw new DomainError('invalid', 'INVALID_NAME', 'Informe um nome com até 120 caracteres.');
  }
  return name;
}

import { Auditor } from '../../shared/application/auditor.js';
import { ChangePassword } from './change-password.js';
import { DefinePassword } from './define-password.js';
import { Identify } from './identify.js';
import { LinkIssuer } from './link-issuer.js';
import { DeactivateUser, InviteUser, ListUsers, UpdateUser } from './manage-users.js';
import type {
  AccessTokens,
  AuditAction,
  Clock,
  IdGenerator,
  Notifier,
  PasswordHasher,
  SecretTokens,
  TenantLocator,
  TenantStore,
} from './ports.js';
import { RefreshSession } from './refresh-session.js';
import { RegisterCompany } from './register-company.js';
import { RequestPasswordReset } from './request-password-reset.js';
import { SessionIssuer } from './session-issuer.js';
import { SignIn } from './sign-in.js';
import { SignOut } from './sign-out.js';

export interface IdentityDependencies {
  store: TenantStore;
  locator: TenantLocator;
  clock: Clock;
  ids: IdGenerator;
  secrets: SecretTokens;
  hasher: PasswordHasher;
  accessTokens: AccessTokens;
  notifier: Notifier;
}

/** Monta os casos de uso. Testes e aplicação passam pelas mesmas ligações. */
export function createIdentity(d: IdentityDependencies) {
  const auditor = new Auditor<AuditAction>(d.ids, d.clock);
  const links = new LinkIssuer(d.secrets, d.ids, d.clock, d.notifier);
  const sessions = new SessionIssuer(d.secrets, d.accessTokens, d.ids, d.clock);

  return {
    registerCompany: new RegisterCompany(d.store, links, auditor, d.ids, d.clock),
    definePassword: new DefinePassword(d.store, d.locator, d.secrets, d.hasher, auditor, d.clock),
    requestPasswordReset: new RequestPasswordReset(d.store, d.locator, links),
    signIn: new SignIn(d.store, d.locator, d.hasher, sessions),
    refreshSession: new RefreshSession(d.store, d.locator, d.secrets, sessions, auditor, d.clock),
    signOut: new SignOut(d.store, d.locator, d.secrets, d.clock),
    changePassword: new ChangePassword(d.store, d.hasher, sessions, auditor, d.clock),
    identify: new Identify(d.store, d.accessTokens),
    inviteUser: new InviteUser(d.store, links, auditor, d.ids, d.clock),
    listUsers: new ListUsers(d.store),
    updateUser: new UpdateUser(d.store, auditor),
    deactivateUser: new DeactivateUser(d.store, auditor, d.clock),
  };
}

export type Identity = ReturnType<typeof createIdentity>;

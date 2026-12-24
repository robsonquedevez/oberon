import { Email } from '../domain/email.js';
import { type Role, User } from '../domain/user.js';
import type { IdentityAuditor } from './ports.js';
import { forbidden, lastAdmin, userNotFound } from './errors.js';
import type { LinkIssuer } from './link-issuer.js';
import type { Clock, IdGenerator, TenantRepositories, TenantStore } from './ports.js';

export class InviteUser {
  constructor(
    private readonly store: TenantStore,
    private readonly links: LinkIssuer,
    private readonly auditor: IdentityAuditor,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(actor: User, input: { name: string; email: string; role: Role }): Promise<User> {
    assertCanManageUsers(actor);
    const user = User.invite({
      id: this.ids.next(),
      companyId: actor.companyId,
      name: input.name,
      email: Email.parse(input.email),
      role: input.role,
      now: this.clock.now(),
    });

    const send = await this.store.run(actor.companyId, async (repositories) => {
      await repositories.users.add(user);
      await this.auditor.record(repositories, 'user.invited', {
        actorId: actor.id,
        targetId: user.id,
      });
      return this.links.issue(repositories, user);
    });
    send();
    return user;
  }
}

export class ListUsers {
  constructor(private readonly store: TenantStore) {}

  async execute(
    actor: User,
    page: { limit: number; cursor: string | null },
  ): Promise<{ users: User[]; nextCursor: string | null }> {
    if (!actor.can('users:read')) throw forbidden();
    // Pede um a mais para saber se existe próxima página.
    const found = await this.store.run(actor.companyId, ({ users }) =>
      users.list({ limit: page.limit + 1, after: page.cursor }),
    );
    const users = found.slice(0, page.limit);
    return { users, nextCursor: found.length > page.limit ? (users.at(-1)?.id ?? null) : null };
  }
}

export class UpdateUser {
  constructor(
    private readonly store: TenantStore,
    private readonly auditor: IdentityAuditor,
  ) {}

  async execute(
    actor: User,
    userId: string,
    changes: { name?: string | undefined; role?: Role | undefined },
  ): Promise<User> {
    assertCanManageUsers(actor);
    return this.store.run(actor.companyId, async (repositories) => {
      const user = await lockUser(repositories, userId);
      let updated = user;
      if (changes.name !== undefined) updated = updated.rename(changes.name);
      if (changes.role !== undefined) updated = updated.withRole(changes.role);

      await assertAdminRemains(repositories, user, updated);
      await repositories.users.update(updated);
      await this.auditor.record(repositories, 'user.updated', {
        actorId: actor.id,
        targetId: userId,
      });
      return updated;
    });
  }
}

/** Usuários são desativados, e não apagados, para preservar o histórico das rondas. */
export class DeactivateUser {
  constructor(
    private readonly store: TenantStore,
    private readonly auditor: IdentityAuditor,
    private readonly clock: Clock,
  ) {}

  async execute(actor: User, userId: string): Promise<void> {
    assertCanManageUsers(actor);
    await this.store.run(actor.companyId, async (repositories) => {
      const now = this.clock.now();
      const user = await lockUser(repositories, userId);
      const updated = user.deactivate();

      await assertAdminRemains(repositories, user, updated);
      await repositories.users.update(updated);
      await repositories.sessions.revokeAllFor(userId, now);
      await repositories.userTokens.invalidateAllFor(userId, now);
      await this.auditor.record(repositories, 'user.deactivated', {
        actorId: actor.id,
        targetId: userId,
      });
    });
  }
}

function assertCanManageUsers(actor: User): void {
  if (!actor.can('users:manage')) throw forbidden();
}

/** Bloqueia a empresa antes do usuário, para que dois administradores não se removam ao mesmo tempo. */
async function lockUser(repositories: TenantRepositories, userId: string): Promise<User> {
  await repositories.companies.lock();
  const user = await repositories.users.findByIdForUpdate(userId);
  if (!user) throw userNotFound();
  return user;
}

async function assertAdminRemains(
  { users }: TenantRepositories,
  before: User,
  after: User,
): Promise<void> {
  const isActiveAdmin = (user: User) => user.role === 'admin' && user.status === 'active';
  if (!isActiveAdmin(before) || isActiveAdmin(after)) return;
  if ((await users.countActive('admin')) <= 1) throw lastAdmin();
}

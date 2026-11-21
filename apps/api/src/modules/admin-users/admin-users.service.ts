import { Injectable } from '@nestjs/common';
import type { AuthenticatedAdmin } from '../../common/auth/authenticated-admin.js';
import { NotFoundError } from '../../common/errors/app-error.js';
import { paginated, type PaginationQuery, skipTake } from '../../common/http/pagination.js';
import type { Db } from '../../database/db-client.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { AuditService, diffChanges } from '../audit/audit.service.js';
import { WeakPasswordError } from '../auth/auth.errors.js';
import { hashPassword } from '../auth/password-hasher.js';
import { checkPassword } from '../auth/password-policy.js';
import { SessionsService } from '../auth/sessions.service.js';
import { EmailInUseError, LastOwnerError, OwnAccessChangeError, UnknownRoleError } from './admin-users.errors.js';
import type { CreateAdminUserBody, ListAdminUsersQuery, UpdateAdminUserBody } from './admin-users.schemas.js';

const OWNER = 'OWNER';

const userSelect = {
  id: true,
  email: true,
  name: true,
  isActive: true,
  lockedUntil: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
  role: { select: { key: true, name: true } },
} satisfies Prisma.AdminUserSelect;

export type AdminUserView = Prisma.AdminUserGetPayload<{
  select: typeof userSelect;
}>;

/**
 * Admin user management (design §7.3, permission users.manage).
 * Safety rules are enforced here, not only in the admin UI (design §9):
 * - nobody changes their own role, active state or password through these endpoints;
 * - at least one active Owner always remains.
 * Users are soft-deleted (design §6.1), so their audit history stays readable.
 */
@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionsService,
    private readonly audit: AuditService,
  ) {}

  async list(query: ListAdminUsersQuery) {
    const where: Prisma.AdminUserWhereInput = {
      deletedAt: null,
      ...(query.q
        ? {
            OR: [{ name: { contains: query.q, mode: 'insensitive' } }, { email: { contains: query.q.toLowerCase() } }],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.adminUser.findMany({
        where,
        select: userSelect,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        ...skipTake(query),
      }),
      this.prisma.adminUser.count({ where }),
    ]);
    return paginated(items, total, query as PaginationQuery);
  }

  async get(id: string): Promise<AdminUserView> {
    const user = await this.prisma.adminUser.findFirst({
      where: { id, deletedAt: null },
      select: userSelect,
    });
    if (!user) throw new NotFoundError('Admin user not found.');
    return user;
  }

  async create(body: CreateAdminUserBody): Promise<AdminUserView> {
    const problems = checkPassword(body.password, { email: body.email });
    if (problems.length > 0) throw new WeakPasswordError(problems);

    const role = await this.findRole(body.roleKey);
    if (
      await this.prisma.adminUser.findUnique({
        where: { email: body.email },
        select: { id: true },
      })
    ) {
      throw new EmailInUseError();
    }
    const passwordHash = await hashPassword(body.password);

    return this.prisma.$transaction(async (tx) => {
      const user = await tx.adminUser
        .create({
          data: {
            email: body.email,
            name: body.name,
            roleId: role.id,
            passwordHash,
            passwordChangedAt: new Date(),
          },
          select: userSelect,
        })
        .catch(rethrowDuplicateEmail);
      await this.audit.record(
        {
          action: 'admin_user.create',
          entityType: 'admin_user',
          entityId: user.id,
          changes: { email: user.email, name: user.name, role: role.key },
        },
        tx,
      );
      return user;
    });
  }

  async update(actor: AuthenticatedAdmin, id: string, body: UpdateAdminUserBody): Promise<AdminUserView> {
    const changesAccess = body.roleKey !== undefined || body.isActive !== undefined;
    if (id === actor.id && changesAccess) throw new OwnAccessChangeError();
    const role = body.roleKey ? await this.findRole(body.roleKey) : undefined;

    return this.prisma.$transaction(async (tx) => {
      const before = await this.lockedTarget(tx, id);
      const losesOwner =
        before.role.key === OWNER && before.isActive && ((role && role.key !== OWNER) || body.isActive === false);
      if (losesOwner) await assertAnotherActiveOwner(tx, id);

      const user = await tx.adminUser.update({
        where: { id },
        data: {
          name: body.name,
          isActive: body.isActive,
          ...(role ? { roleId: role.id } : {}),
        },
        select: userSelect,
      });

      if (body.isActive === false && before.isActive) await this.sessions.revokeAllForUser(id, {}, tx);

      const changes = diffChanges(
        { name: before.name, role: before.role.key, isActive: before.isActive },
        { name: body.name, role: role?.key, isActive: body.isActive },
      );
      if (Object.keys(changes).length > 0) {
        await this.audit.record(
          {
            action: 'admin_user.update',
            entityType: 'admin_user',
            entityId: id,
            changes,
          },
          tx,
        );
      }
      return user;
    });
  }

  async remove(actor: AuthenticatedAdmin, id: string): Promise<void> {
    if (id === actor.id) throw new OwnAccessChangeError();
    await this.prisma.$transaction(async (tx) => {
      const before = await this.lockedTarget(tx, id);
      if (before.role.key === OWNER && before.isActive) await assertAnotherActiveOwner(tx, id);
      await tx.adminUser.update({
        where: { id },
        data: { deletedAt: new Date(), isActive: false },
      });
      const revoked = await this.sessions.revokeAllForUser(id, {}, tx);
      await this.audit.record(
        {
          action: 'admin_user.delete',
          entityType: 'admin_user',
          entityId: id,
          changes: { email: before.email, sessionsRevoked: revoked },
        },
        tx,
      );
    });
  }

  /** Owner sets a new password for someone else (design §8.2: no reset emails). Unlocks the account and signs it out everywhere. */
  async resetPassword(actor: AuthenticatedAdmin, id: string, password: string): Promise<void> {
    if (id === actor.id) throw new OwnAccessChangeError();
    const target = await this.get(id);
    const problems = checkPassword(password, { email: target.email });
    if (problems.length > 0) throw new WeakPasswordError(problems);
    const passwordHash = await hashPassword(password);

    await this.prisma.$transaction(async (tx) => {
      await tx.adminUser.update({
        where: { id },
        data: {
          passwordHash,
          passwordChangedAt: new Date(),
          failedLoginCount: 0,
          lockedUntil: null,
        },
      });
      const revoked = await this.sessions.revokeAllForUser(id, {}, tx);
      await this.audit.record(
        {
          action: 'admin_user.reset_password',
          entityType: 'admin_user',
          entityId: id,
          changes: { sessionsRevoked: revoked },
        },
        tx,
      );
    });
  }

  async listRoles() {
    const roles = await this.prisma.role.findMany({
      orderBy: { key: 'asc' },
      include: {
        _count: { select: { adminUsers: { where: { deletedAt: null } } } },
      },
    });
    return roles.map(({ _count, createdAt: _c, updatedAt: _u, ...role }) => ({
      ...role,
      userCount: _count.adminUsers,
    }));
  }

  private async findRole(key: string) {
    const role = await this.prisma.role.findUnique({
      where: { key },
      select: { id: true, key: true },
    });
    if (!role) throw new UnknownRoleError();
    return role;
  }

  /** Loads the target and locks its row until the transaction ends. */
  private async lockedTarget(tx: Db, id: string) {
    await tx.$queryRaw`SELECT id FROM admin_user WHERE id = ${id}::uuid FOR UPDATE`;
    const user = await tx.adminUser.findFirst({
      where: { id, deletedAt: null },
      select: {
        id: true,
        email: true,
        name: true,
        isActive: true,
        role: { select: { key: true } },
      },
    });
    if (!user) throw new NotFoundError('Admin user not found.');
    return user;
  }
}

/**
 * Throws unless another active Owner exists. Locks the active Owner rows, so two
 * Owners demoting each other at the same moment cannot leave zero Owners: the
 * second transaction waits, then sees the first one's change.
 */
async function assertAnotherActiveOwner(tx: Db, exceptId: string): Promise<void> {
  const owners = await tx.$queryRaw<{ id: string }[]>`
    SELECT u.id FROM admin_user u JOIN role r ON r.id = u.role_id
    WHERE r.key = ${OWNER} AND u.is_active AND u.deleted_at IS NULL
    FOR UPDATE OF u`;
  if (!owners.some((owner) => owner.id !== exceptId)) throw new LastOwnerError();
}

function rethrowDuplicateEmail(error: unknown): never {
  if (error instanceof Error && (error as { code?: string }).code === 'P2002') throw new EmailInUseError();
  throw error;
}

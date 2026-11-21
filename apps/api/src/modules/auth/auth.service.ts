import { Injectable, Logger } from '@nestjs/common';
import type { AuthenticatedAdmin } from '../../common/auth/authenticated-admin.js';
import type { ClientInfo } from '../../common/auth/decorators.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { InvalidCredentialsError, WeakPasswordError, WrongCurrentPasswordError } from './auth.errors.js';
import { burnPasswordCheck, hashPassword, needsRehash, verifyPassword } from './password-hasher.js';
import { checkPassword } from './password-policy.js';
import { SessionsService } from './sessions.service.js';

/** Account lockout (design §8.2): this many wrong passwords in a row lock the account… */
export const MAX_FAILED_LOGINS = 5;
/** …for this long. */
export const LOCKOUT_MS = 15 * 60 * 1000;

export interface AdminProfile {
  id: string;
  email: string;
  name: string;
  role: { key: string; name: string };
  permissions: string[];
}

export interface LoginResult {
  token: string;
  expiresAt: Date;
  idleTimeoutMinutes: number;
  admin: AdminProfile;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionsService,
    private readonly audit: AuditService,
  ) {}

  async login(email: string, password: string, client: ClientInfo, now = new Date()): Promise<LoginResult> {
    const user = await this.prisma.adminUser.findUnique({
      where: { email },
      include: { role: true },
    });

    if (!user || user.deletedAt || !user.isActive) {
      await burnPasswordCheck(password); // same timing as a real check
      this.logger.warn('Failed sign-in for an unknown or disabled account', {
        ip: client.ip,
      });
      if (user)
        await this.audit.record({
          action: 'auth.login_failed',
          entityType: 'admin_user',
          entityId: user.id,
          changes: { reason: 'inactive' },
          actorId: null,
        });
      throw new InvalidCredentialsError();
    }

    if (user.lockedUntil && user.lockedUntil > now) {
      await burnPasswordCheck(password);
      await this.audit.record({
        action: 'auth.login_failed',
        entityType: 'admin_user',
        entityId: user.id,
        changes: { reason: 'locked' },
        actorId: null,
      });
      throw new InvalidCredentialsError();
    }

    if (!(await verifyPassword(user.passwordHash, password))) {
      await this.registerFailure(user.id, now);
      throw new InvalidCredentialsError();
    }

    const rehashed = needsRehash(user.passwordHash) ? await hashPassword(password) : undefined;
    const session = await this.prisma.$transaction(async (tx) => {
      await tx.adminUser.update({
        where: { id: user.id },
        data: {
          failedLoginCount: 0,
          lockedUntil: null,
          lastLoginAt: now,
          ...(rehashed ? { passwordHash: rehashed } : {}),
        },
      });
      await this.sessions.pruneEnded(user.id, tx, now);
      const created = await this.sessions.create(user.id, client, tx, now);
      await this.audit.record(
        {
          action: 'auth.login',
          entityType: 'admin_user',
          entityId: user.id,
          changes: { sessionId: created.sessionId },
          actorId: user.id,
        },
        tx,
      );
      return created;
    });

    return {
      token: session.token,
      expiresAt: session.expiresAt,
      idleTimeoutMinutes: this.sessions.idleTimeoutMinutes,
      admin: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: { key: user.role.key, name: user.role.name },
        permissions: [...user.role.permissions],
      },
    };
  }

  async logout(admin: AuthenticatedAdmin): Promise<void> {
    await this.sessions.revoke(admin.sessionId);
    await this.audit.record({
      action: 'auth.logout',
      entityType: 'admin_user',
      entityId: admin.id,
    });
  }

  async changePassword(admin: AuthenticatedAdmin, currentPassword: string, newPassword: string): Promise<void> {
    const user = await this.prisma.adminUser.findUniqueOrThrow({
      where: { id: admin.id },
    });
    if (!(await verifyPassword(user.passwordHash, currentPassword))) throw new WrongCurrentPasswordError();

    const problems = checkPassword(newPassword, { email: user.email });
    if (newPassword === currentPassword) problems.push('Choose a password different from the current one.');
    if (problems.length > 0) throw new WeakPasswordError(problems, 'newPassword');

    const passwordHash = await hashPassword(newPassword);
    await this.prisma.$transaction(async (tx) => {
      await tx.adminUser.update({
        where: { id: user.id },
        data: { passwordHash, passwordChangedAt: new Date() },
      });
      // Other devices are signed out; this one stays signed in (design §8.2).
      const revoked = await this.sessions.revokeAllForUser(user.id, { except: admin.sessionId }, tx);
      await this.audit.record(
        {
          action: 'auth.password_change',
          entityType: 'admin_user',
          entityId: user.id,
          changes: { otherSessionsRevoked: revoked },
        },
        tx,
      );
    });
  }

  profile(admin: AuthenticatedAdmin): AdminProfile {
    return {
      id: admin.id,
      email: admin.email,
      name: admin.name,
      role: admin.role,
      permissions: [...admin.permissions].sort(),
    };
  }

  /** Counts a wrong password; the 5th in a row locks the account for 15 minutes. */
  private async registerFailure(userId: string, now: Date): Promise<void> {
    // Atomic increment, so parallel attempts cannot slip past the limit.
    const { failedLoginCount } = await this.prisma.adminUser.update({
      where: { id: userId },
      data: { failedLoginCount: { increment: 1 } },
      select: { failedLoginCount: true },
    });

    if (failedLoginCount >= MAX_FAILED_LOGINS) {
      const lockedUntil = new Date(now.getTime() + LOCKOUT_MS);
      await this.prisma.adminUser.update({
        where: { id: userId },
        data: { lockedUntil, failedLoginCount: 0 },
      });
      await this.audit.record({
        action: 'auth.lockout',
        entityType: 'admin_user',
        entityId: userId,
        changes: { lockedUntil: lockedUntil.toISOString() },
        actorId: null,
      });
      this.logger.warn('Admin account locked after repeated failed sign-ins', {
        adminId: userId,
      });
    } else {
      await this.audit.record({
        action: 'auth.login_failed',
        entityType: 'admin_user',
        entityId: userId,
        changes: { reason: 'wrong_password', failedLoginCount },
        actorId: null,
      });
    }
  }
}

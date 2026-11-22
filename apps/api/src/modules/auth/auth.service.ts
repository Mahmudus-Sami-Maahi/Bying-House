import { SlidingWindow } from '../../common/http/sliding-window.js';
import { Injectable, Logger } from '@nestjs/common';
import type { AuthenticatedAdmin } from '../../common/auth/authenticated-admin.js';
import type { ClientInfo } from '../../common/auth/decorators.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { InvalidCredentialsError, WeakPasswordError, WrongCurrentPasswordError, TooManyPasswordAttemptsError } from './auth.errors.js';
import { burnPasswordCheck, hashPassword, needsRehash, verifyPassword } from './password-hasher.js';
import { checkPassword } from './password-policy.js';
import { SessionsService } from './sessions.service.js';

/** Account lockout (design §8.2): this many wrong passwords in a row lock the account… */
export const MAX_FAILED_LOGINS = 5;
/** …for this long. */
export const LOCKOUT_MS = 15 * 60 * 1000;
/** A valid UUID that no admin has: the timing-equalising update on unknown accounts matches nothing. */
const NO_ADMIN_ID = '00000000-0000-7000-8000-000000000000';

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

  /** Wrong current passwords in "change password", per admin (5 per 15 minutes). */
  private readonly wrongCurrentPasswords = new SlidingWindow(MAX_FAILED_LOGINS, LOCKOUT_MS);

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
      // Always one database write here too (Phase 12): a wrong password on a real account writes
      // its failure count, so without this the response time would reveal which e-mails exist.
      // It also leaves owners a trace of attempts on unknown accounts (the e-mail is not stored).
      // The same counter update a real failure makes, matching no row, keeps the two paths alike.
      await this.prisma.adminUser.updateMany({ where: { id: user?.id ?? NO_ADMIN_ID }, data: { failedLoginCount: { increment: 0 } } });
      await this.audit.record({
        action: 'auth.login_failed',
        entityType: 'admin_user',
        entityId: user?.id ?? null,
        changes: { reason: user ? 'inactive' : 'unknown_account' },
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
    // Someone holding a stolen session must not be able to guess the password without limit (Phase 12):
    // refused before the check, so a correct guess during the block cannot get through either.
    const wait = this.wrongCurrentPasswords.retryAfter(admin.id);
    if (wait !== null) throw new TooManyPasswordAttemptsError(wait);
    const user = await this.prisma.adminUser.findUniqueOrThrow({
      where: { id: admin.id },
    });
    if (!(await verifyPassword(user.passwordHash, currentPassword))) {
      this.wrongCurrentPasswords.take(admin.id);
      throw new WrongCurrentPasswordError();
    }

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

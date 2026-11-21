import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthenticatedAdmin } from '../../common/auth/authenticated-admin.js';
import type { ClientInfo } from '../../common/auth/decorators.js';
import type { Env } from '../../config/env.schema.js';
import type { Db } from '../../database/db-client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { generateSessionToken, hashSessionToken, SESSION_TOKEN_PATTERN } from './session-token.js';

/** `last_seen_at` is written at most this often, so reads do not turn into a write per request. */
const TOUCH_INTERVAL_MS = 5 * 60 * 1000;
/** Ended sessions are kept this long (visible in "my sessions" history and for investigations). */
const ENDED_SESSION_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export interface CreatedSession {
  token: string;
  sessionId: string;
  expiresAt: Date;
}

/**
 * Opaque server-side sessions (design §8). A session is valid while:
 * not revoked, before its absolute expiry, active within the idle window,
 * and its admin is active and not deleted.
 */
@Injectable()
export class SessionsService {
  private readonly idleMs: number;
  private readonly absoluteMs: number;
  private readonly pepper: string;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService<Env, true>,
  ) {
    this.idleMs = config.get('SESSION_IDLE_MINUTES', { infer: true }) * 60 * 1000;
    this.absoluteMs = config.get('SESSION_ABSOLUTE_HOURS', { infer: true }) * 60 * 60 * 1000;
    this.pepper = config.get('SESSION_PEPPER', { infer: true });
  }

  get idleTimeoutMinutes(): number {
    return this.idleMs / 60_000;
  }

  async create(
    adminUserId: string,
    client: ClientInfo,
    db: Db = this.prisma,
    now = new Date(),
  ): Promise<CreatedSession> {
    const token = generateSessionToken();
    const expiresAt = new Date(now.getTime() + this.absoluteMs);
    const session = await db.session.create({
      data: {
        tokenHash: hashSessionToken(token, this.pepper),
        adminUserId,
        expiresAt,
        lastSeenAt: now,
        createdAt: now,
        ip: client.ip ?? null,
        userAgent: client.userAgent ?? null,
      },
      select: { id: true },
    });
    return { token, sessionId: session.id, expiresAt };
  }

  /** Resolves a bearer token to the signed-in admin, or null. Never throws for a bad token. */
  async authenticate(token: string, now = new Date()): Promise<AuthenticatedAdmin | null> {
    if (!SESSION_TOKEN_PATTERN.test(token)) return null;

    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashSessionToken(token, this.pepper) },
      include: { adminUser: { include: { role: true } } },
    });
    if (!session || !this.isUsable(session, now)) return null;

    const user = session.adminUser;
    if (!user.isActive || user.deletedAt) return null;

    if (now.getTime() - session.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
      // Conditional update: concurrent requests do not race to write the same row.
      await this.prisma.session.updateMany({
        where: { id: session.id, lastSeenAt: session.lastSeenAt },
        data: { lastSeenAt: now },
      });
    }

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: { key: user.role.key, name: user.role.name },
      permissions: new Set(user.role.permissions),
      sessionId: session.id,
    };
  }

  /** Sessions of one admin that can still be used, newest first. */
  async listActive(adminUserId: string, now = new Date()) {
    const sessions = await this.prisma.session.findMany({
      where: {
        adminUserId,
        revokedAt: null,
        expiresAt: { gt: now },
        lastSeenAt: { gt: new Date(now.getTime() - this.idleMs) },
      },
      orderBy: { lastSeenAt: 'desc' },
      select: {
        id: true,
        createdAt: true,
        lastSeenAt: true,
        expiresAt: true,
        ip: true,
        userAgent: true,
      },
    });
    return sessions;
  }

  /** Revokes one session if it belongs to the admin. Returns false when there is no such active session. */
  async revokeOwn(adminUserId: string, sessionId: string, now = new Date()): Promise<boolean> {
    const { count } = await this.prisma.session.updateMany({
      where: { id: sessionId, adminUserId, revokedAt: null },
      data: { revokedAt: now },
    });
    return count > 0;
  }

  async revoke(sessionId: string, db: Db = this.prisma, now = new Date()): Promise<void> {
    await db.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: now },
    });
  }

  /** Signs an admin out everywhere (optionally keeping one session, e.g. the one changing the password). */
  async revokeAllForUser(
    adminUserId: string,
    options: { except?: string } = {},
    db: Db = this.prisma,
    now = new Date(),
  ): Promise<number> {
    const { count } = await db.session.updateMany({
      where: {
        adminUserId,
        revokedAt: null,
        ...(options.except ? { id: { not: options.except } } : {}),
      },
      data: { revokedAt: now },
    });
    return count;
  }

  /** Deletes an admin's sessions that ended more than 30 days ago (run at each sign-in). */
  async pruneEnded(adminUserId: string, db: Db = this.prisma, now = new Date()): Promise<void> {
    const cutoff = new Date(now.getTime() - ENDED_SESSION_RETENTION_MS);
    await db.session.deleteMany({
      where: {
        adminUserId,
        OR: [{ expiresAt: { lt: cutoff } }, { revokedAt: { lt: cutoff } }, { lastSeenAt: { lt: cutoff } }],
      },
    });
  }

  private isUsable(session: { revokedAt: Date | null; expiresAt: Date; lastSeenAt: Date }, now: Date): boolean {
    return (
      session.revokedAt === null &&
      session.expiresAt.getTime() > now.getTime() &&
      now.getTime() - session.lastSeenAt.getTime() < this.idleMs
    );
  }
}

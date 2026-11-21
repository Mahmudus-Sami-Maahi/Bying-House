import { type CanActivate, type ExecutionContext, Injectable, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ForbiddenError, UnauthenticatedError } from '../../modules/auth/auth.errors.js';
import { SessionsService } from '../../modules/auth/sessions.service.js';
import { currentRequestContext } from '../request-context.js';
import { IS_PUBLIC, REQUIRED_PERMISSIONS } from './decorators.js';

/**
 * The single global guard for every route (design §8–9), in this order:
 *
 * 1. `@Public()`                → allowed, no session needed.
 * 2. No access decorator at all → 403. Deny by default: a route someone forgot
 *    to protect is closed, never open.
 * 3. No valid Bearer session    → 401 UNAUTHENTICATED.
 * 4. Missing permission         → 403 FORBIDDEN.
 *
 * The API reads no cookies: the token travels only in the Authorization header,
 * so cross-site request forgery against the API is not possible (design §8.2).
 */
@Injectable()
export class AccessGuard implements CanActivate {
  private readonly logger = new Logger(AccessGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return false;
    const targets = [context.getHandler(), context.getClass()];

    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const required = this.reflector.getAllAndOverride<string[] | undefined>(REQUIRED_PERMISSIONS, targets);
    if (required === undefined) {
      this.logger.error(
        `Route without an access rule was blocked: ${context.getClass().name}.${context.getHandler().name}`,
      );
      throw new ForbiddenError();
    }

    const request = context.switchToHttp().getRequest<Request>();
    const token = bearerToken(request);
    const admin = token ? await this.sessions.authenticate(token) : null;
    if (!admin) throw new UnauthenticatedError();

    request.admin = admin;
    const store = currentRequestContext();
    if (store) store.adminId = admin.id;

    const missing = required.filter((permission) => !admin.permissions.has(permission));
    if (missing.length > 0) throw new ForbiddenError();
    return true;
  }
}

function bearerToken(request: Request): string | undefined {
  const header = request.header('authorization');
  const match = header ? /^Bearer\s+(\S+)$/i.exec(header.trim()) : null;
  return match?.[1];
}

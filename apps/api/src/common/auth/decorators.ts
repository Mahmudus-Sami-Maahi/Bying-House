import {
  applyDecorators,
  createParamDecorator,
  type ExecutionContext,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiUnauthorizedResponse } from '@nestjs/swagger';
import type { Request } from 'express';
import type { Permission } from '../../modules/access-control/permissions.js';
import type { AuthenticatedAdmin } from './authenticated-admin.js';

export const IS_PUBLIC = 'auth:public';
export const REQUIRED_PERMISSIONS = 'auth:permissions';

/**
 * Access rules (design §9). Every route must declare one of these, otherwise
 * it is DENIED (403) — a forgotten decorator can never expose an endpoint.
 */

/** No session needed (public site endpoints, login, health checks). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Any signed-in admin, whatever their role (e.g. "me", logout, own sessions). */
export const Authenticated = () =>
  applyDecorators(
    SetMetadata(REQUIRED_PERMISSIONS, [] satisfies Permission[]),
    ApiBearerAuth('session'),
    ApiUnauthorizedResponse({
      description: 'No valid session (UNAUTHENTICATED)',
    }),
  );

/** A signed-in admin whose role has ALL of these permissions. */
export const RequirePermissions = (...permissions: [Permission, ...Permission[]]) =>
  applyDecorators(
    SetMetadata(REQUIRED_PERMISSIONS, permissions),
    ApiBearerAuth('session'),
    ApiUnauthorizedResponse({
      description: 'No valid session (UNAUTHENTICATED)',
    }),
    ApiForbiddenResponse({
      description: `Requires permission: ${permissions.join(', ')} (FORBIDDEN)`,
    }),
  );

/** The signed-in admin. Only valid on routes guarded by @Authenticated or @RequirePermissions. */
export const CurrentAdmin = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthenticatedAdmin => {
  const admin = ctx.switchToHttp().getRequest<Request>().admin;
  if (!admin) throw new UnauthorizedException();
  return admin;
});

/** Request metadata for sessions and audit entries. */
export interface ClientInfo {
  ip?: string;
  userAgent?: string;
}

export const Client = createParamDecorator((_data: unknown, ctx: ExecutionContext): ClientInfo => {
  const req = ctx.switchToHttp().getRequest<Request>();
  return { ip: req.clientIp, userAgent: req.clientUserAgent };
});

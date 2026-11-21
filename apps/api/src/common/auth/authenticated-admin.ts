import type { Permission } from '../../modules/access-control/permissions.js';

/** The signed-in admin, attached to the request by SessionAuthGuard. */
export interface AuthenticatedAdmin {
  id: string;
  email: string;
  name: string;
  role: { key: string; name: string };
  /** Loaded from the role on every request, so role changes apply immediately. */
  permissions: ReadonlySet<string>;
  sessionId: string;
}

export function hasPermission(admin: AuthenticatedAdmin, permission: Permission): boolean {
  return admin.permissions.has(permission);
}

declare global {
  // Express request augmentation (types only).
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      admin?: AuthenticatedAdmin;
      clientIp?: string;
      clientUserAgent?: string;
    }
  }
}

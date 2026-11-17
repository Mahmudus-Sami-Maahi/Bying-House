/**
 * Permission keys and the default roles (docs/backend/02-architecture.md §9).
 *
 * Keys are defined in code; which role has which key is stored in the
 * database (`role.permissions`), so a role can be adjusted later without a
 * code change. The reference seed creates missing roles with these defaults
 * and never overwrites a role that already exists.
 */
export const PERMISSIONS = {
  USERS_MANAGE: 'users.manage',
  SETTINGS_MANAGE: 'settings.manage',
  CONTENT_WRITE: 'content.write',
  CONTENT_PUBLISH: 'content.publish',
  CATALOG_WRITE: 'catalog.write',
  MEDIA_WRITE: 'media.write',
  INQUIRIES_READ: 'inquiries.read',
  INQUIRIES_MANAGE: 'inquiries.manage',
  AUDIT_READ: 'audit.read',
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ALL_PERMISSIONS: readonly Permission[] =
  Object.values(PERMISSIONS);

export interface RoleDefinition {
  key: 'OWNER' | 'EDITOR' | 'SALES';
  name: string;
  description: string;
  permissions: readonly Permission[];
}

export const DEFAULT_ROLES: readonly RoleDefinition[] = [
  {
    key: 'OWNER',
    name: 'Owner',
    description:
      'Full access, including admin users, settings and the audit log.',
    permissions: ALL_PERMISSIONS,
  },
  {
    key: 'EDITOR',
    name: 'Editor',
    description: 'Edits and publishes website content, catalog and media.',
    permissions: [
      PERMISSIONS.CONTENT_WRITE,
      PERMISSIONS.CONTENT_PUBLISH,
      PERMISSIONS.CATALOG_WRITE,
      PERMISSIONS.MEDIA_WRITE,
    ],
  },
  {
    key: 'SALES',
    name: 'Sales',
    description: 'Reads and manages buyer inquiries.',
    permissions: [PERMISSIONS.INQUIRIES_READ, PERMISSIONS.INQUIRIES_MANAGE],
  },
];

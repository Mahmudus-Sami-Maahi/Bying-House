import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { hashSessionToken } from '../src/modules/auth/session-token.js';
import { createTestUsers, PASSWORDS, type TestUsers } from './utils/auth-fixtures.js';
import { createTestApp } from './utils/create-test-app.js';
import { ProbeModule } from './utils/probe.module.js';
import { createTestPrismaClient, truncateAllTables } from './utils/test-database.js';

const INTERNAL_KEY = process.env.INTERNAL_API_KEY!;
const PEPPER = process.env.SESSION_PEPPER!;

/**
 * Phase 5: sign-in, sessions, lockout, throttling, access control and admin
 * user management, through the real HTTP stack and a real PostgreSQL.
 */
describe('Authentication and authorization (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;
  let users: TestUsers;

  const http = () => request(app.getHttpServer());
  const login = (email: string, password: string) => http().post('/api/v1/admin/auth/login').send({ email, password });
  const tokenFor = async (who: keyof TestUsers) => {
    const res = await login(users[who].email, PASSWORDS[who]).expect(200);
    return res.body.data.token as string;
  };
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    app = await createTestApp({ imports: [ProbeModule] });
  });
  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });
  beforeEach(async () => {
    await truncateAllTables(prisma);
    users = await createTestUsers(prisma);
  });

  describe('sign-in', () => {
    it('returns a session token and the admin profile; stores only a peppered hash of the token', async () => {
      const res = await login('OWNER@metamax.test ', PASSWORDS.owner).expect(200);
      const { token, admin, expiresAt, idleTimeoutMinutes } = res.body.data;
      expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(admin).toMatchObject({ email: 'owner@metamax.test', role: { key: 'OWNER' } });
      expect(admin.permissions).toContain('users.manage');
      expect(idleTimeoutMinutes).toBe(120);
      expect(new Date(expiresAt).getTime() - Date.now()).toBeGreaterThan(11.9 * 3600_000);

      const session = await prisma.session.findFirstOrThrow({ where: { adminUserId: users.owner.id } });
      expect(session.tokenHash).toBe(hashSessionToken(token, PEPPER));
      expect(JSON.stringify(session)).not.toContain(token);

      const user = await prisma.adminUser.findUniqueOrThrow({ where: { id: users.owner.id } });
      expect(user.lastLoginAt).toBeInstanceOf(Date);
      expect(await prisma.auditLog.count({ where: { action: 'auth.login', entityId: users.owner.id } })).toBe(1);
    });

    it('gives the same answer for a wrong password and an unknown email', async () => {
      const wrong = await login(users.owner.email, 'not the right password').expect(401);
      const unknown = await login('nobody@metamax.test', 'not the right password').expect(401);
      expect(wrong.body.error.code).toBe('INVALID_CREDENTIALS');
      expect(unknown.body.error.code).toBe('INVALID_CREDENTIALS');
      expect(wrong.body.error.message).toBe(unknown.body.error.message);
    });

    it('rejects deactivated and deleted accounts with the same answer', async () => {
      await prisma.adminUser.update({ where: { id: users.editor.id }, data: { isActive: false } });
      await prisma.adminUser.update({ where: { id: users.sales.id }, data: { deletedAt: new Date() } });
      expect((await login(users.editor.email, PASSWORDS.editor).expect(401)).body.error.code).toBe(
        'INVALID_CREDENTIALS',
      );
      expect((await login(users.sales.email, PASSWORDS.sales).expect(401)).body.error.code).toBe('INVALID_CREDENTIALS');
    });

    it('validates the request body (422)', async () => {
      const res = await http().post('/api/v1/admin/auth/login').send({ email: 'not-an-email' }).expect(422);
      expect(res.body.error.details.map((d: { path: string }) => d.path).sort()).toEqual(['email', 'password']);
    });

    it('locks the account for 15 minutes after 5 wrong passwords, even for the right password', async () => {
      for (let i = 0; i < 5; i += 1) await login(users.editor.email, 'wrong password attempt').expect(401);

      const locked = await prisma.adminUser.findUniqueOrThrow({ where: { id: users.editor.id } });
      expect(locked.lockedUntil!.getTime() - Date.now()).toBeGreaterThan(14 * 60_000);
      expect(await prisma.auditLog.count({ where: { action: 'auth.lockout', entityId: users.editor.id } })).toBe(1);

      await login(users.editor.email, PASSWORDS.editor).expect(401);

      // When the lock has expired, the right password works and the counter is reset.
      await prisma.adminUser.update({
        where: { id: users.editor.id },
        data: { lockedUntil: new Date(Date.now() - 1000) },
      });
      await login(users.editor.email, PASSWORDS.editor).expect(200);
      const after = await prisma.adminUser.findUniqueOrThrow({ where: { id: users.editor.id } });
      expect(after).toMatchObject({ failedLoginCount: 0, lockedUntil: null });
    });

    it('records the visitor IP forwarded by Next.js only with the internal key', async () => {
      await http()
        .post('/api/v1/admin/auth/login')
        .set('X-Internal-Key', INTERNAL_KEY)
        .set('X-Client-Ip', '203.0.113.9')
        .set('X-Client-User-Agent', 'Mozilla/5.0 Test')
        .send({ email: users.owner.email, password: PASSWORDS.owner })
        .expect(200);
      await http()
        .post('/api/v1/admin/auth/login')
        .set('X-Client-Ip', '198.51.100.66') // no key: ignored
        .send({ email: users.editor.email, password: PASSWORDS.editor })
        .expect(200);

      const owner = await prisma.session.findFirstOrThrow({ where: { adminUserId: users.owner.id } });
      expect(owner).toMatchObject({ ip: '203.0.113.9', userAgent: 'Mozilla/5.0 Test' });
      const editor = await prisma.session.findFirstOrThrow({ where: { adminUserId: users.editor.id } });
      expect(editor.ip).not.toBe('198.51.100.66');
    });
  });

  describe('sessions', () => {
    it('requires a valid Bearer token', async () => {
      expect((await http().get('/api/v1/admin/auth/me').expect(401)).body.error.code).toBe('UNAUTHENTICATED');
      await http().get('/api/v1/admin/auth/me').set(auth('not-a-token')).expect(401);
      await http()
        .get('/api/v1/admin/auth/me')
        .set(auth('A'.repeat(43)))
        .expect(401);
      await http().get('/api/v1/admin/auth/me').set('Cookie', 'session=whatever').expect(401);

      const token = await tokenFor('sales');
      const me = await http().get('/api/v1/admin/auth/me').set(auth(token)).expect(200);
      expect(me.body.data).toMatchObject({
        email: users.sales.email,
        permissions: ['inquiries.manage', 'inquiries.read'],
      });
    });

    it('ends sessions after the idle timeout, the absolute expiry, or revocation', async () => {
      const idle = await tokenFor('owner');
      await prisma.session.updateMany({
        where: { tokenHash: hashSessionToken(idle, PEPPER) },
        data: { lastSeenAt: new Date(Date.now() - 121 * 60_000) },
      });
      await http().get('/api/v1/admin/auth/me').set(auth(idle)).expect(401);

      const expired = await tokenFor('owner');
      await prisma.session.updateMany({
        where: { tokenHash: hashSessionToken(expired, PEPPER) },
        data: { expiresAt: new Date(Date.now() - 1000), createdAt: new Date(Date.now() - 13 * 3600_000) },
      });
      await http().get('/api/v1/admin/auth/me').set(auth(expired)).expect(401);

      const revoked = await tokenFor('owner');
      await prisma.session.updateMany({
        where: { tokenHash: hashSessionToken(revoked, PEPPER) },
        data: { revokedAt: new Date() },
      });
      await http().get('/api/v1/admin/auth/me').set(auth(revoked)).expect(401);
    });

    it('signs out with logout', async () => {
      const token = await tokenFor('editor');
      await http().post('/api/v1/admin/auth/logout').set(auth(token)).expect(204);
      await http().get('/api/v1/admin/auth/me').set(auth(token)).expect(401);
    });

    it('lists own sessions and revokes one of them', async () => {
      const first = await tokenFor('editor');
      const second = await tokenFor('editor');
      const list = await http().get('/api/v1/admin/auth/sessions').set(auth(second)).expect(200);
      expect(list.body.data).toHaveLength(2);
      const other = list.body.data.find((s: { current: boolean }) => !s.current);

      await http().delete(`/api/v1/admin/auth/sessions/${other.id}`).set(auth(second)).expect(204);
      await http().get('/api/v1/admin/auth/me').set(auth(first)).expect(401);
      await http().get('/api/v1/admin/auth/me').set(auth(second)).expect(200);

      // Someone else's session (or an unknown one) is "not found".
      const ownerToken = await tokenFor('owner');
      const ownerSession = await prisma.session.findFirstOrThrow({ where: { adminUserId: users.owner.id } });
      await http().delete(`/api/v1/admin/auth/sessions/${ownerSession.id}`).set(auth(second)).expect(404);
      await http().get('/api/v1/admin/auth/me').set(auth(ownerToken)).expect(200);
    });

    it('changes the password, keeps this session and signs out the others', async () => {
      const kept = await tokenFor('editor');
      const other = await tokenFor('editor');
      const change = (body: object) => http().post('/api/v1/admin/auth/change-password').set(auth(kept)).send(body);

      expect(
        (await change({ currentPassword: 'wrong', newPassword: 'a brand new passphrase' }).expect(422)).body.error.code,
      ).toBe('WRONG_CURRENT_PASSWORD');
      expect(
        (await change({ currentPassword: PASSWORDS.editor, newPassword: 'password1234' }).expect(422)).body.error.code,
      ).toBe('PASSWORD_TOO_WEAK');
      await change({ currentPassword: PASSWORDS.editor, newPassword: 'a brand new passphrase' }).expect(204);

      await http().get('/api/v1/admin/auth/me').set(auth(kept)).expect(200);
      await http().get('/api/v1/admin/auth/me').set(auth(other)).expect(401);
      await login(users.editor.email, PASSWORDS.editor).expect(401);
      await login(users.editor.email, 'a brand new passphrase').expect(200);
    });
  });

  describe('access control', () => {
    it('denies a route that declares no access rule, even to an Owner (deny by default)', async () => {
      const token = await tokenFor('owner');
      await http().get('/api/v1/probe-undeclared').expect(403);
      const res = await http().get('/api/v1/probe-undeclared').set(auth(token)).expect(403);
      expect(res.body).not.toHaveProperty('data');
    });

    it('enforces permissions per role', async () => {
      const [owner, editor, sales] = [await tokenFor('owner'), await tokenFor('editor'), await tokenFor('sales')];
      await http().get('/api/v1/admin/users').set(auth(owner)).expect(200);
      expect((await http().get('/api/v1/admin/users').set(auth(editor)).expect(403)).body.error.code).toBe('FORBIDDEN');
      await http().get('/api/v1/admin/users').set(auth(sales)).expect(403);
      await http().get('/api/v1/admin/users').expect(401);
    });

    it('applies a role change to existing sessions immediately', async () => {
      const editor = await tokenFor('editor');
      await http().get('/api/v1/admin/roles').set(auth(editor)).expect(403);
      const ownerRole = await prisma.role.findUniqueOrThrow({ where: { key: 'OWNER' } });
      await prisma.adminUser.update({ where: { id: users.editor.id }, data: { roleId: ownerRole.id } });
      await http().get('/api/v1/admin/roles').set(auth(editor)).expect(200);
    });

    it('keeps public routes public', async () => {
      await http().get('/api/health/live').expect(200);
      await http().post('/api/v1/probe/echo').send({ name: 'Paris', email: 'buyer@example.com' }).expect(201);
    });
  });

  describe('admin users', () => {
    let owner: string;
    beforeEach(async () => {
      owner = await tokenFor('owner');
    });
    const as = (token: string) => ({
      get: (path: string) => http().get(`/api/v1/admin${path}`).set(auth(token)),
      post: (path: string, body?: object) => http().post(`/api/v1/admin${path}`).set(auth(token)).send(body),
      patch: (path: string, body: object) => http().patch(`/api/v1/admin${path}`).set(auth(token)).send(body),
      delete: (path: string) => http().delete(`/api/v1/admin${path}`).set(auth(token)),
    });

    it('creates a user (email normalised) and rejects duplicates, weak passwords and unknown roles', async () => {
      const created = await as(owner)
        .post('/users', {
          email: ' New.Editor@MetaMax.test ',
          name: 'New Editor',
          roleKey: 'EDITOR',
          password: 'a long editor passphrase',
        })
        .expect(201);
      expect(created.body.data).toMatchObject({
        email: 'new.editor@metamax.test',
        role: { key: 'EDITOR' },
        isActive: true,
      });
      expect(created.body.data).not.toHaveProperty('passwordHash');
      await login('new.editor@metamax.test', 'a long editor passphrase').expect(200);

      const dup = await as(owner)
        .post('/users', {
          email: 'new.editor@metamax.test',
          name: 'Again',
          roleKey: 'EDITOR',
          password: 'another long passphrase',
        })
        .expect(409);
      expect(dup.body.error.code).toBe('EMAIL_IN_USE');

      const weak = await as(owner)
        .post('/users', { email: 'weak@metamax.test', name: 'Weak', roleKey: 'SALES', password: 'qwerty123456' })
        .expect(422);
      expect(weak.body.error.code).toBe('PASSWORD_TOO_WEAK');

      const role = await as(owner)
        .post('/users', {
          email: 'role@metamax.test',
          name: 'Role',
          roleKey: 'ADMIN',
          password: 'a long valid passphrase',
        })
        .expect(422);
      expect(role.body.error.details[0].path).toBe('roleKey');

      const audit = await prisma.auditLog.findFirstOrThrow({
        where: { action: 'admin_user.create', entityId: created.body.data.id },
      });
      expect(JSON.stringify(audit.changes)).not.toMatch(/passphrase/);
    });

    it('lists, searches and pages users', async () => {
      const all = await as(owner).get('/users').expect(200);
      expect(all.body.meta).toEqual({ page: 1, pageSize: 20, total: 3, totalPages: 1 });
      const search = await as(owner).get('/users?q=SALES&pageSize=1').expect(200);
      expect(search.body.data.map((u: { email: string }) => u.email)).toEqual(['sales@metamax.test']);
      await as(owner).get('/users?pageSize=500').expect(422);
    });

    it('updates name and role, and records the change in the audit log', async () => {
      const res = await as(owner)
        .patch(`/users/${users.sales.id}`, { name: 'Sales Lead', roleKey: 'EDITOR' })
        .expect(200);
      expect(res.body.data).toMatchObject({ name: 'Sales Lead', role: { key: 'EDITOR' } });
      const audit = await prisma.auditLog.findFirstOrThrow({
        where: { action: 'admin_user.update', entityId: users.sales.id },
      });
      expect(audit.changes).toEqual({
        name: { from: 'Test sales', to: 'Sales Lead' },
        role: { from: 'SALES', to: 'EDITOR' },
      });
      expect(audit.adminUserId).toBe(users.owner.id);
    });

    it('stops anyone changing their own access', async () => {
      const own = `/users/${users.owner.id}`;
      expect((await as(owner).patch(own, { roleKey: 'EDITOR' }).expect(409)).body.error.code).toBe(
        'CANNOT_CHANGE_OWN_ACCESS',
      );
      await as(owner).patch(own, { isActive: false }).expect(409);
      await as(owner).delete(own).expect(409);
      await as(owner).post(`${own}/reset-password`, { password: 'reset my own password' }).expect(409);
      await as(owner).patch(own, { name: 'Renamed Owner' }).expect(200); // own name is fine
    });

    it('always keeps at least one active Owner', async () => {
      // Roles are editable in the database: an Editor role that may manage users
      // is the only way to act on the last Owner without being an Owner.
      await prisma.role.update({ where: { key: 'EDITOR' }, data: { permissions: { push: 'users.manage' } } });
      const editor = await tokenFor('editor');
      const target = `/users/${users.owner.id}`;

      expect((await as(editor).patch(target, { roleKey: 'SALES' }).expect(409)).body.error.code).toBe('LAST_OWNER');
      await as(editor).patch(target, { isActive: false }).expect(409);
      await as(editor).delete(target).expect(409);

      // With a second active Owner, the first one can be demoted…
      await as(owner).patch(`/users/${users.sales.id}`, { roleKey: 'OWNER' }).expect(200);
      await as(editor).patch(target, { roleKey: 'SALES' }).expect(200);
      expect(await prisma.adminUser.count({ where: { role: { key: 'OWNER' }, isActive: true, deletedAt: null } })).toBe(
        1,
      );
      // …and the new single Owner is protected in turn.
      await as(editor).delete(`/users/${users.sales.id}`).expect(409);
    });

    it('signs a user out everywhere when deactivated or deleted', async () => {
      const salesToken = await tokenFor('sales');
      await as(owner).patch(`/users/${users.sales.id}`, { isActive: false }).expect(200);
      await http().get('/api/v1/admin/auth/me').set(auth(salesToken)).expect(401);
      await login(users.sales.email, PASSWORDS.sales).expect(401);

      const editorToken = await tokenFor('editor');
      await as(owner).delete(`/users/${users.editor.id}`).expect(204);
      await http().get('/api/v1/admin/auth/me').set(auth(editorToken)).expect(401);
      await as(owner).get(`/users/${users.editor.id}`).expect(404);
      const row = await prisma.adminUser.findUniqueOrThrow({ where: { id: users.editor.id } });
      expect(row.deletedAt).toBeInstanceOf(Date); // soft delete: audit history stays linked
    });

    it('resets another admin password: unlocks the account and ends their sessions', async () => {
      const salesToken = await tokenFor('sales');
      await prisma.adminUser.update({
        where: { id: users.sales.id },
        data: { lockedUntil: new Date(Date.now() + 600_000), failedLoginCount: 3 },
      });

      await as(owner)
        .post(`/users/${users.sales.id}/reset-password`, { password: 'reset by the owner 2026' })
        .expect(204);
      await http().get('/api/v1/admin/auth/me').set(auth(salesToken)).expect(401);
      await login(users.sales.email, 'reset by the owner 2026').expect(200);
      await as(owner)
        .post(`/users/${users.owner.id}/reset-password`, { password: 'reset my own password' })
        .expect(409);
    });

    it('lists roles with their permissions', async () => {
      const res = await as(owner).get('/roles').expect(200);
      expect(res.body.data.map((r: { key: string }) => r.key)).toEqual(['EDITOR', 'OWNER', 'SALES']);
      expect(res.body.data.find((r: { key: string }) => r.key === 'OWNER').userCount).toBe(1);
    });

    it('validates IDs in the path', async () => {
      await as(owner).get('/users/not-a-uuid').expect(422);
    });
  });
});

describe('Login rate limit (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    app = await createTestApp({ env: { LOGIN_RATE_LIMIT: '3', LOGIN_RATE_WINDOW_SECONDS: '900' } });
    await truncateAllTables(prisma);
  });
  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  const attempt = (headers: Record<string, string> = {}) =>
    request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .set(headers)
      .send({ email: 'nobody@metamax.test', password: 'whatever it is' });

  it('allows a few attempts per client IP, then answers 429 with Retry-After', async () => {
    const visitor = { 'X-Internal-Key': INTERNAL_KEY, 'X-Client-Ip': '203.0.113.50' };
    for (let i = 0; i < 3; i += 1) await attempt(visitor).expect(401);
    const blocked = await attempt(visitor).expect(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
    expect(blocked.headers['retry-after']).toBeDefined();

    // A different visitor relayed by the same Next.js server is not affected.
    await attempt({ 'X-Internal-Key': INTERNAL_KEY, 'X-Client-Ip': '203.0.113.51' }).expect(401);
  });

  it('cannot be bypassed by sending X-Client-Ip without the internal key', async () => {
    for (let i = 0; i < 3; i += 1) await attempt({ 'X-Client-Ip': `198.51.100.${i}` }).expect(401);
    await attempt({ 'X-Client-Ip': '198.51.100.99' }).expect(429);
  });
});

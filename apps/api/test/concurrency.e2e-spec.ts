import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { createTestUsers, PASSWORDS } from './utils/auth-fixtures.js';
import { createTestApp } from './utils/create-test-app.js';
import { createTestPrismaClient, truncateAllTables } from './utils/test-database.js';

/**
 * Concurrent authenticated requests must not interfere with each other.
 * The admin panel issues several API calls per page in parallel (Promise.all).
 */
describe('Concurrent requests (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;
  let token: string;

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    app = await createTestApp();
    await truncateAllTables(prisma);
    const users = await createTestUsers(prisma);
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .send({ email: users.owner.email, password: PASSWORDS.owner })
      .expect(200);
    token = res.body.data.token;
  });
  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('answers 6 parallel authenticated requests correctly, three rounds in a row', async () => {
    const paths = [
      '/api/v1/admin/auth/me',
      '/api/v1/admin/roles',
      '/api/v1/admin/users',
      '/api/v1/admin/auth/sessions',
      '/api/v1/admin/roles',
      '/api/v1/admin/users',
    ];
    for (let round = 0; round < 3; round += 1) {
      const responses = await Promise.all(
        paths.map((path) => request(app.getHttpServer()).get(path).set('Authorization', `Bearer ${token}`)),
      );
      const statuses = responses.map((r) => r.status);
      expect(statuses, `round ${round + 1}: ${statuses.join(' ')}`).toEqual([200, 200, 200, 200, 200, 200]);
      expect(responses[0].body.data.email).toBe('owner@metamax.test');
      expect(responses[1].body.data.map((r: { key: string }) => r.key)).toEqual(['EDITOR', 'OWNER', 'SALES']);
    }
  });
});

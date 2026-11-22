import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PASSWORDS, type TestUsers } from './auth-fixtures.js';

export type Who = keyof TestUsers;

/** Signs every test admin in and returns their session tokens. */
export async function signInAll(app: NestExpressApplication, users: TestUsers): Promise<Record<Who, string>> {
  const tokens = {} as Record<Who, string>;
  for (const who of ['owner', 'editor', 'sales'] as const) {
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .send({ email: users[who].email, password: PASSWORDS[who] })
      .expect(200);
    tokens[who] = res.body.data.token;
  }
  return tokens;
}

/** Admin API calls (`/api/v1/admin…`) with a Bearer token. */
export function adminClient(app: NestExpressApplication, token: string) {
  const http = () => request(app.getHttpServer());
  const auth = { Authorization: `Bearer ${token}` };
  return {
    get: (p: string) => http().get(`/api/v1/admin${p}`).set(auth),
    post: (p: string, body?: object) => http().post(`/api/v1/admin${p}`).set(auth).send(body),
    patch: (p: string, body: object) => http().patch(`/api/v1/admin${p}`).set(auth).send(body),
    put: (p: string, body: object) => http().put(`/api/v1/admin${p}`).set(auth).send(body),
    delete: (p: string) => http().delete(`/api/v1/admin${p}`).set(auth),
  };
}

/** Public API reads (`/api/v1/public…`), no session. */
export function publicClient(app: NestExpressApplication) {
  return (p: string) => request(app.getHttpServer()).get(`/api/v1/public${p}`);
}

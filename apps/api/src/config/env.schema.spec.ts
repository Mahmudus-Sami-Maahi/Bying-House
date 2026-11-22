import { validateEnv } from './validate-env.js';

const base = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  SESSION_PEPPER: 'k3Jx9mQv2Lr8Tz5Wp1Yc7Nh4Bd6Fs0Ga',
  INTERNAL_API_KEY: 'Qe8Rt2Yu6Io0Pa4Sd9Fg3Hj7Kl1Zx5Cv',
};

describe('validateEnv: authentication secrets', () => {
  it('applies session and login-throttle defaults', () => {
    expect(validateEnv(base)).toMatchObject({
      SESSION_IDLE_MINUTES: 120,
      SESSION_ABSOLUTE_HOURS: 12,
      LOGIN_RATE_LIMIT: 10,
      LOGIN_RATE_WINDOW_SECONDS: 900,
    });
  });

  it('requires both secrets', () => {
    const { SESSION_PEPPER: _p, INTERNAL_API_KEY: _k, ...rest } = base;
    expect(() => validateEnv(rest)).toThrow(/SESSION_PEPPER[\s\S]*INTERNAL_API_KEY/);
  });

  it('rejects secrets shorter than 32 characters without echoing them', () => {
    const error = (() => {
      try {
        validateEnv({ ...base, SESSION_PEPPER: 'too-short-secret' });
      } catch (e) {
        return e as Error;
      }
    })();
    expect(error?.message).toMatch(/SESSION_PEPPER: must be at least 32 characters/);
    expect(error?.message).not.toContain('too-short-secret');
  });

  it('rejects placeholder secrets in production only', () => {
    const placeholder = {
      ...base,
      INTERNAL_API_KEY: 'dev-only-internal-api-key-change-me-00000000',
    };
    expect(() => validateEnv(placeholder)).not.toThrow();
    expect(() => validateEnv({ ...placeholder, NODE_ENV: 'production' })).toThrow(
      /INTERNAL_API_KEY: must be a real random secret in production/,
    );
  });
});

describe('validateEnv: website revalidation', () => {
  it('treats empty REVALIDATE_URL / REVALIDATE_SECRET as not set (webhooks disabled)', () => {
    const env = validateEnv({ ...base, REVALIDATE_URL: '', REVALIDATE_SECRET: '  ' });
    expect(env.REVALIDATE_URL).toBeUndefined();
    expect(env.REVALIDATE_SECRET).toBeUndefined();
  });

  it('validates them when set', () => {
    expect(() => validateEnv({ ...base, REVALIDATE_URL: 'not a url' })).toThrow(/REVALIDATE_URL/);
    expect(() => validateEnv({ ...base, REVALIDATE_SECRET: 'short' })).toThrow(/REVALIDATE_SECRET/);
    // A webhook URL without its secret is refused (Phase 12): the website would reject every call.
    expect(() => validateEnv({ ...base, REVALIDATE_URL: 'http://web:3000/api/revalidate' })).toThrow(/REVALIDATE_SECRET/);
    const secret = 'a-long-random-revalidation-secret-0123456789';
    expect(
      validateEnv({ ...base, REVALIDATE_URL: 'http://web:3000/api/revalidate', REVALIDATE_SECRET: secret }).REVALIDATE_URL,
    ).toBe('http://web:3000/api/revalidate');
  });
});

describe('validateEnv', () => {
  it('applies development defaults', () => {
    const env = validateEnv(base);
    expect(env).toMatchObject({
      NODE_ENV: 'development',
      PORT: 4000,
      APP_VERSION: 'dev',
      CORS_ORIGINS: [],
      TRUST_PROXY_HOPS: 1,
      LOG_LEVEL: 'log',
      LOG_FORMAT: 'pretty',
      SWAGGER_ENABLED: true,
    });
  });

  it('defaults to JSON logs and no API docs in production', () => {
    const env = validateEnv({ ...base, NODE_ENV: 'production' });
    expect(env.LOG_FORMAT).toBe('json');
    expect(env.SWAGGER_ENABLED).toBe(false);
  });

  it('lets production enable API docs explicitly', () => {
    expect(validateEnv({ ...base, NODE_ENV: 'production', SWAGGER_ENABLED: 'true' }).SWAGGER_ENABLED).toBe(true);
  });

  it('parses a comma-separated CORS origin list', () => {
    const env = validateEnv({
      ...base,
      CORS_ORIGINS: 'https://example.com, http://localhost:3000 ,',
    });
    expect(env.CORS_ORIGINS).toEqual(['https://example.com', 'http://localhost:3000']);
  });

  it('rejects a CORS origin that is not an http(s) URL', () => {
    expect(() => validateEnv({ ...base, CORS_ORIGINS: 'javascript:alert(1)' })).toThrow(/CORS_ORIGINS/);
  });

  it('rejects a non-PostgreSQL DATABASE_URL', () => {
    expect(() => validateEnv({ DATABASE_URL: 'mysql://user:pass@localhost/db' })).toThrow(/DATABASE_URL/);
  });

  it('names every invalid variable without echoing secret values', () => {
    let message = '';
    try {
      validateEnv({
        DATABASE_URL: 'mysql://user:supersecret@localhost/db',
        PORT: 'abc',
      });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain('DATABASE_URL');
    expect(message).toContain('PORT');
    expect(message).not.toContain('supersecret');
  });

  it('requires DATABASE_URL', () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL/);
  });
});

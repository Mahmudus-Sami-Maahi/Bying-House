import { hash } from '@node-rs/argon2';
import { ARGON2_PARAMS, burnPasswordCheck, hashPassword, needsRehash, verifyPassword } from './password-hasher.js';

describe('password hashing (Argon2id)', () => {
  it('hashes with Argon2id and the configured parameters', async () => {
    const stored = await hashPassword('a strong test passphrase');
    expect(stored).toMatch(
      new RegExp(
        `^\\$argon2id\\$v=19\\$m=${ARGON2_PARAMS.memoryCost},t=${ARGON2_PARAMS.timeCost},p=${ARGON2_PARAMS.parallelism}\\$`,
      ),
    );
    expect(stored).not.toContain('a strong test passphrase');
    expect(needsRehash(stored)).toBe(false);
  });

  it('verifies the right password only', async () => {
    const stored = await hashPassword('a strong test passphrase');
    await expect(verifyPassword(stored, 'a strong test passphrase')).resolves.toBe(true);
    await expect(verifyPassword(stored, 'a strong test passphrasE')).resolves.toBe(false);
  });

  it('treats a malformed stored hash as a wrong password, not an error', async () => {
    await expect(verifyPassword('not-a-hash', 'anything')).resolves.toBe(false);
  });

  it('flags hashes made with other parameters for upgrade', async () => {
    const weaker = await hash('a strong test passphrase', { memoryCost: 8192, timeCost: 1, parallelism: 1 });
    expect(needsRehash(weaker)).toBe(true);
    expect(needsRehash('$2b$10$bcryptstylehash')).toBe(true);
  });

  it('runs a real verification for unknown accounts (timing equalisation)', async () => {
    await expect(burnPasswordCheck('whatever')).resolves.toBeUndefined();
  });
});

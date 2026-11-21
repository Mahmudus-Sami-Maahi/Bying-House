import { hash, verify } from '@node-rs/argon2';

/**
 * Argon2id password hashing (design §8.2). Parameters follow the OWASP
 * Password Storage Cheat Sheet minimum for Argon2id: 19 MiB memory,
 * 2 iterations, 1 lane. Raising them later is safe: hashes made with older
 * parameters are upgraded on the next successful login (needsRehash).
 *
 * @node-rs/argon2 uses Argon2id by default and ships prebuilt binaries
 * (no native compile step in Docker).
 */
export const ARGON2_PARAMS = {
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

export function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_PARAMS);
}

/** True only for a correct password. Malformed hashes count as "wrong", never as an error to the caller. */
export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

/** True when the stored hash is not Argon2id with the current parameters. */
export function needsRehash(passwordHash: string): boolean {
  const match = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$/.exec(passwordHash);
  if (!match) return true;
  const [, m, t, p] = match.map(Number);
  return m !== ARGON2_PARAMS.memoryCost || t !== ARGON2_PARAMS.timeCost || p !== ARGON2_PARAMS.parallelism;
}

/**
 * A real hash of a random value, verified when the account does not exist (or
 * is locked/inactive), so the response time does not reveal which emails exist.
 */
let dummyHash: Promise<string> | undefined;
export async function burnPasswordCheck(password: string): Promise<void> {
  dummyHash ??= hashPassword(`dummy-${Math.random()}-${Date.now()}`);
  await verifyPassword(await dummyHash, password);
}

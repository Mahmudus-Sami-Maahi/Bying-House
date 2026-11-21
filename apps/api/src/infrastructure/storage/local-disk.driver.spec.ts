import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LocalDiskDriver } from './local-disk.driver.js';
import { InvalidStorageKeyError } from './storage.driver.js';

describe('LocalDiskDriver', () => {
  let root: string;
  let driver: LocalDiskDriver;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mmf-media-'));
    driver = new LocalDiskDriver(root);
  });
  afterEach(() => rm(root, { recursive: true, force: true }));

  const read = async (key: string) => {
    const file = await driver.open(key);
    if (!file) return null;
    const chunks: Buffer[] = [];
    for await (const chunk of file.stream) chunks.push(chunk as Buffer);
    return { size: file.size, text: Buffer.concat(chunks).toString() };
  };

  it('writes, reads, checks and deletes files', async () => {
    const key = '2026/11/0190d0a0-0000-7000-8000-000000000001.webp';
    expect(await driver.exists(key)).toBe(false);
    await driver.put(key, Buffer.from('hello'), 'image/webp');
    expect(await driver.exists(key)).toBe(true);
    expect(await read(key)).toEqual({ size: 5, text: 'hello' });
    // No temporary files are left behind.
    expect(await readdir(join(root, '2026', '11'))).toEqual(['0190d0a0-0000-7000-8000-000000000001.webp']);
    await driver.delete(key);
    await driver.delete(key); // missing is fine
    expect(await driver.open(key)).toBeNull();
  });

  it('never leaves its root, whatever the key', async () => {
    for (const key of ['../escape.webp', '2026/../../escape', '/etc/passwd', 'C:/Windows/x', 'a\\b', '', 'a//b', '.hidden', 'a/./b']) {
      await expect(driver.put(key, Buffer.from('x'), 'text/plain'), key).rejects.toBeInstanceOf(InvalidStorageKeyError);
    }
  });

  it('reports whether it can be written to', async () => {
    expect(await driver.healthy()).toBe(true);
    expect(await readdir(root)).toEqual([]);
  });
});

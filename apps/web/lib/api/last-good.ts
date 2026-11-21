import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

/*
 * Last good copy of each public API answer (Phase 11, change resilience).
 *
 * Public pages are cached by Next.js, but after a restart the cache is empty.
 * If the API is down at that moment, the website would have nothing to show.
 * So every successful public read is also kept here (in memory and on disk),
 * and a failed read falls back to it. Only public data is stored: the same
 * content anyone can see on the website, never personal data.
 *
 * Disk location: API_SNAPSHOT_DIR (default .data/api-snapshots, git-ignored;
 * in Docker a volume, so copies survive a container restart).
 */

interface Entry {
  savedAt: string;
  data: unknown;
}

const memory = new Map<string, Entry>();
const lastWrite = new Map<string, number>();
/** Disk writes per key at most this often; the memory copy is always current. */
const WRITE_EVERY_MS = 60_000;

const dir = () => resolve(process.env.API_SNAPSHOT_DIR ?? ".data/api-snapshots");
const fileFor = (key: string) => join(dir(), `${createHash("sha256").update(key).digest("hex").slice(0, 32)}.json`);

export async function rememberGood(key: string, data: unknown): Promise<void> {
  const entry = { savedAt: new Date().toISOString(), data };
  memory.set(key, entry);
  const now = Date.now();
  if (now - (lastWrite.get(key) ?? 0) < WRITE_EVERY_MS) return;
  lastWrite.set(key, now);
  try {
    await mkdir(dir(), { recursive: true });
    const file = fileFor(key);
    const temp = `${file}.${randomUUID()}.part`;
    await writeFile(temp, JSON.stringify(entry));
    await rename(temp, file);
  } catch (error) {
    // Losing a fallback copy is not worth failing a page over; say so in the log.
    console.warn("[api] could not store a fallback copy", { key, error: String(error) });
  }
}

export async function recallGood(key: string): Promise<Entry | null> {
  const cached = memory.get(key);
  if (cached) return cached;
  try {
    const entry = JSON.parse(await readFile(fileFor(key), "utf8")) as Entry;
    memory.set(key, entry);
    return entry;
  } catch {
    return null; // no copy yet: the caller reports the original failure
  }
}

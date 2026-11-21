import { HttpStatus } from '@nestjs/common';
import { AppError } from '../errors/app-error.js';
import type { ContentStatus } from './schemas.js';

/** `PUT …/order` received a list that is not exactly the current list. */
export class OrderMismatchError extends AppError {
  constructor() {
    super(
      'ORDER_MISMATCH',
      'The list has changed since it was loaded. Reload the page and try again.',
      HttpStatus.CONFLICT,
    );
  }
}

interface Positioned {
  id: string;
  position: number;
}

/** Any Prisma delegate with `findMany` and `update` (typed loosely on purpose; the callers are typed). */
export interface OrderableDelegate {
  findMany(args: {
    where?: unknown;
    select: { id: true; position: true };
    orderBy: { position: 'asc' };
  }): Promise<Positioned[]>;
  update(args: { where: { id: string }; data: { position: number } }): Promise<unknown>;
}

/**
 * Every ordered list has a unique `(scope, position)` index, so positions
 * cannot simply be swapped. Rows are first moved far out of the way, then
 * set to their final 0-based position (design §6.3 note in 04-database.md).
 * Must run inside a transaction: pass the transaction's delegate.
 */
export async function applyOrder(delegate: OrderableDelegate, scope: unknown, ids: string[]): Promise<void> {
  const current = await delegate.findMany({
    where: scope,
    select: { id: true, position: true },
    orderBy: { position: 'asc' },
  });
  const currentIds = new Set(current.map((row) => row.id));
  const unique = new Set(ids);
  if (unique.size !== ids.length || unique.size !== currentIds.size || ids.some((id) => !currentIds.has(id))) {
    throw new OrderMismatchError();
  }
  const already = current.every((row, index) => row.id === ids[index]);
  if (already) return;

  const OFFSET = 100_000;
  for (const [index, id] of ids.entries()) await delegate.update({ where: { id }, data: { position: OFFSET + index } });
  for (const [index, id] of ids.entries()) await delegate.update({ where: { id }, data: { position: index } });
}

/** The position for a new row: after the last one in its scope. */
export async function nextPosition(delegate: OrderableDelegate, scope: unknown): Promise<number> {
  const rows = await delegate.findMany({
    where: scope,
    select: { id: true, position: true },
    orderBy: { position: 'asc' },
  });
  return rows.length === 0 ? 0 : rows[rows.length - 1].position + 1;
}

/**
 * `published_at` is set the first time something is published and kept
 * afterwards (the database also requires it when status is PUBLISHED).
 */
export function publishedAtFor(
  status: ContentStatus | undefined,
  current: Date | null,
  now = new Date(),
): Date | null | undefined {
  if (status === undefined) return undefined;
  if (status === 'PUBLISHED') return current ?? now;
  return current;
}

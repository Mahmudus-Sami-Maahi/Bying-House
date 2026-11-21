import { z } from 'zod';
import { PaginatedResult } from '../interceptors/response-envelope.interceptor.js';

/** `?page=1&pageSize=20` (design §7.1): pageSize at most 100. */
export const paginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type PaginationQuery = z.infer<typeof paginationQuery>;

export function skipTake({ page, pageSize }: PaginationQuery): {
  skip: number;
  take: number;
} {
  return { skip: (page - 1) * pageSize, take: pageSize };
}

export function paginated<T>(items: T[], total: number, { page, pageSize }: PaginationQuery): PaginatedResult<T> {
  return new PaginatedResult(items, {
    page,
    pageSize,
    total,
    totalPages: Math.ceil(total / pageSize),
  });
}

export const paginationMetaSchema = z.object({
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
  totalPages: z.number().int(),
});

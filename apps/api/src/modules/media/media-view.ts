import type { Prisma } from '../../generated/prisma/client.js';

/** Columns needed to render an image reference. */
export const mediaSelect = {
  id: true,
  source: true,
  storageKey: true,
  externalUrl: true,
  altText: true,
  width: true,
  height: true,
} satisfies Prisma.MediaAssetSelect;

export type MediaRow = Prisma.MediaAssetGetPayload<{ select: typeof mediaSelect }>;

export interface MediaView {
  id: string;
  url: string;
  alt: string;
  width: number | null;
  height: number | null;
}

/** Resolves the public URL: external assets keep theirs; uploads live under MEDIA_PUBLIC_BASE_URL (Phase 9). */
export function toMediaView(row: MediaRow, mediaBaseUrl: string): MediaView {
  const url =
    row.source === 'EXTERNAL' ? (row.externalUrl ?? '') : `${mediaBaseUrl.replace(/\/$/, '')}/${row.storageKey ?? ''}`;
  return { id: row.id, url, alt: row.altText, width: row.width, height: row.height };
}

export function toMediaViewOrNull(row: MediaRow | null | undefined, mediaBaseUrl: string): MediaView | null {
  return row ? toMediaView(row, mediaBaseUrl) : null;
}

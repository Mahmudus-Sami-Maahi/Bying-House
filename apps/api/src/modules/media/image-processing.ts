import { HttpStatus } from '@nestjs/common';
import sharp, { type Metadata, type Sharp } from 'sharp';
import { AppError } from '../../common/errors/app-error.js';

/*
 * Upload pipeline (design §11):
 * 1. The real file type is read from its first bytes, never from the file
 *    name or the type the browser claims.
 * 2. sharp decodes it; anything that does not decode as an image is refused.
 * 3. It is re-encoded as WebP: EXIF/GPS and anything embedded are dropped,
 *    phone photos are turned upright, very large images are scaled down.
 */

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_INPUT_DIMENSION = 8000;
/** Longest edge kept; next/image produces the smaller responsive sizes from it. */
export const MAX_STORED_DIMENSION = 3200;
const WEBP_QUALITY = 82;

export type ImageKind = 'jpeg' | 'png' | 'webp' | 'avif';

export class UnsupportedImageError extends AppError {
  constructor(message = 'Upload a JPEG, PNG, WebP or AVIF image.') {
    super('UNSUPPORTED_MEDIA_TYPE', message, HttpStatus.UNSUPPORTED_MEDIA_TYPE);
  }
}

/** Identifies the image type by its signature (magic bytes). */
export function detectImageKind(bytes: Uint8Array): ImageKind | null {
  const at = (offset: number, ...values: number[]) => values.every((v, i) => bytes[offset + i] === v);
  const ascii = (offset: number, text: string) => at(offset, ...Array.from(Buffer.from(text, 'latin1')));
  if (at(0, 0xff, 0xd8, 0xff)) return 'jpeg';
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'png';
  if (ascii(0, 'RIFF') && ascii(8, 'WEBP')) return 'webp';
  // ISO-BMFF: "ftyp" box with an AVIF brand.
  if (ascii(4, 'ftyp') && (ascii(8, 'avif') || ascii(8, 'avis'))) return 'avif';
  return null;
}

export interface ProcessedImage {
  data: Buffer;
  contentType: 'image/webp';
  extension: 'webp';
  width: number;
  height: number;
}

// Image work is CPU-heavy: keep it from starving the API on a small VPS.
sharp.concurrency(2);
let running = 0;
const waiting: (() => void)[] = [];
async function withSlot<T>(work: () => Promise<T>): Promise<T> {
  if (running >= 2) await new Promise<void>((resolve) => waiting.push(resolve));
  running += 1;
  try {
    return await work();
  } finally {
    running -= 1;
    waiting.shift()?.();
  }
}

export async function processImage(input: Buffer): Promise<ProcessedImage> {
  if (input.length === 0) throw new UnsupportedImageError('The file is empty.');
  const kind = detectImageKind(input);
  if (!kind) throw new UnsupportedImageError();

  return withSlot(async () => {
    let image: Sharp;
    let meta: Metadata;
    try {
      image = sharp(input, { limitInputPixels: MAX_INPUT_DIMENSION * MAX_INPUT_DIMENSION, failOn: 'error' });
      meta = await image.metadata();
    } catch {
      throw new UnsupportedImageError('The file could not be read as an image. It may be damaged.');
    }
    // The decoder must agree with the signature (e.g. no JPEG header on another format).
    const decoded = meta.format === 'heif' ? 'avif' : meta.format;
    if (decoded !== kind) throw new UnsupportedImageError('The file content does not match an allowed image type.');
    if (!meta.width || !meta.height || meta.width > MAX_INPUT_DIMENSION || meta.height > MAX_INPUT_DIMENSION) {
      throw new UnsupportedImageError(`Images can be at most ${MAX_INPUT_DIMENSION} × ${MAX_INPUT_DIMENSION} pixels.`);
    }

    try {
      const { data, info } = await image
        .rotate() // apply the EXIF orientation, then the EXIF data is dropped
        .resize({ width: MAX_STORED_DIMENSION, height: MAX_STORED_DIMENSION, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: WEBP_QUALITY, effort: 4 })
        .toBuffer({ resolveWithObject: true });
      return { data, contentType: 'image/webp', extension: 'webp', width: info.width, height: info.height };
    } catch {
      throw new UnsupportedImageError('The image could not be processed. Try saving it again as JPEG or PNG.');
    }
  });
}

/** A file name safe to keep as metadata: no path, no control characters, at most 255 characters. */
export function cleanFilename(name: string | undefined): string | null {
  if (!name) return null;
  const base = name.split(/[\\/]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  const clean = base.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 255);
  return clean || null;
}

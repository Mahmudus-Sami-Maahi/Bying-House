import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import {
  cleanFilename,
  detectImageKind,
  ImageQueueFullError,
  MAX_STORED_DIMENSION,
  MAX_WAITING_IMAGES,
  processImage,
} from './image-processing.js';

const solid = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: { r: 200, g: 120, b: 40 } } });

describe('image upload pipeline', () => {
  it('recognises images by their bytes, not their name', async () => {
    expect(detectImageKind(await solid(4, 4).jpeg().toBuffer())).toBe('jpeg');
    expect(detectImageKind(await solid(4, 4).png().toBuffer())).toBe('png');
    expect(detectImageKind(await solid(4, 4).webp().toBuffer())).toBe('webp');
    expect(detectImageKind(await solid(4, 4).avif().toBuffer())).toBe('avif');
    expect(detectImageKind(await solid(4, 4).gif().toBuffer())).toBeNull();
    expect(detectImageKind(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
    expect(detectImageKind(Buffer.from('MZ\x90\x00 executable'))).toBeNull();
  });

  it('re-encodes to WebP and keeps the size of normal images', async () => {
    const out = await processImage(await solid(640, 480).png().toBuffer());
    expect(out).toMatchObject({ contentType: 'image/webp', extension: 'webp', width: 640, height: 480 });
    expect(detectImageKind(out.data)).toBe('webp');
  });

  it('scales very large images down to the stored maximum', async () => {
    const out = await processImage(await solid(4000, 2000).jpeg().toBuffer());
    expect(out.width).toBe(MAX_STORED_DIMENSION);
    expect(out.height).toBe(MAX_STORED_DIMENSION / 2);
  });

  it('turns phone photos upright and drops EXIF and GPS data', async () => {
    // 300×100 stored sideways (EXIF orientation 6 = rotate 90° clockwise to view).
    const input = await solid(300, 100)
      .jpeg()
      .withMetadata({ orientation: 6 })
      .withExif({ IFD0: { Make: 'TestPhone' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '23/1 48/1 0/1' } })
      .toBuffer();
    const out = await processImage(input);
    expect([out.width, out.height]).toEqual([100, 300]);
    const meta = await sharp(out.data).metadata();
    expect(meta.exif).toBeUndefined();
    expect(meta.orientation).toBeUndefined();
  });

  it('refuses files that are not supported images', async () => {
    await expect(processImage(Buffer.alloc(0))).rejects.toMatchObject({ code: 'UNSUPPORTED_MEDIA_TYPE', status: 415 });
    await expect(processImage(await solid(4, 4).gif().toBuffer())).rejects.toMatchObject({ status: 415 });
    // A JPEG signature on garbage.
    await expect(processImage(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]))).rejects.toMatchObject({
      status: 415,
    });
    // A PNG signature on a JPEG body: the decoder disagrees with the signature.
    const jpeg = await solid(8, 8).jpeg().toBuffer();
    const forged = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), jpeg]);
    await expect(processImage(forged)).rejects.toMatchObject({ status: 415 });
  });

  it('refuses images wider or taller than 8000 pixels', async () => {
    const wide = await solid(8001, 2).png().toBuffer();
    await expect(processImage(wide)).rejects.toMatchObject({ status: 415, message: expect.stringContaining('8000') });
  });

  it('keeps only a harmless file name', () => {
    expect(cleanFilename('C:\\Users\\me\\Pictures\\factory floor.JPG')).toBe('factory floor.JPG');
    expect(cleanFilename('../../etc/passwd')).toBe('passwd');
    expect(cleanFilename('a\u0000b\u001f.png')).toBe('ab.png');
    expect(cleanFilename(undefined)).toBeNull();
    expect(cleanFilename('/')).toBeNull();
  });
  it('answers 503 instead of queueing without limit when many uploads arrive at once', async () => {
    const png = await solid(320, 240).png().toBuffer();
    // Two run, MAX_WAITING_IMAGES wait, the next one is refused straight away.
    const jobs = Array.from({ length: 2 + MAX_WAITING_IMAGES + 1 }, () => processImage(png));
    const results = await Promise.allSettled(jobs);
    const refused = results.filter((r) => r.status === 'rejected');
    expect(refused).toHaveLength(1);
    expect((refused[0] as PromiseRejectedResult).reason).toBeInstanceOf(ImageQueueFullError);
    expect((refused[0] as PromiseRejectedResult).reason.status).toBe(503);
    // The queue drains: the next upload is processed normally.
    await expect(processImage(png)).resolves.toMatchObject({ width: 320 });
  });
});

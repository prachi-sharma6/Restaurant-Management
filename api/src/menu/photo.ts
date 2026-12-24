import sharp from 'sharp';
import { HttpError } from '../http/errors.js';

const FORMATS = new Set(['jpeg', 'png', 'webp']);

/**
 * Turns an uploaded file into a small WebP photo. The file is always decoded and drawn again,
 * so nothing but an image can be stored, and hidden details such as GPS location are dropped.
 */
export async function toDishPhoto(file: Buffer) {
  try {
    // The pixel limit stops small files that unpack into enormous images.
    const image = sharp(file, { limitInputPixels: 50_000_000 });
    // Checks the content itself. The type sent by the browser proves nothing.
    const { format } = await image.metadata();
    if (!FORMATS.has(format)) throw new Error(`Unsupported format: ${format}`);
    const webp = await image
      .rotate()
      .resize({ width: 1000, height: 1000, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer();
    return new Uint8Array(webp);
  } catch {
    throw new HttpError(
      400,
      'BAD_PHOTO',
      'This photo can’t be used. Choose a JPEG, PNG or WebP image.',
    );
  }
}

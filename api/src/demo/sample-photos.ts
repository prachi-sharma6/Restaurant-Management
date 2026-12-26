import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { parse } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Prisma } from '../generated/prisma/client.js';
import { toDishPhoto } from '../menu/photo.js';

const FOLDER = fileURLToPath(new URL('../../sample-photos/', import.meta.url));

/** "Dal Makhani" becomes "dal-makhani", which is the name of its file. */
export const fileNameOf = (dish: string) =>
  dish
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

async function readPhotos(folder: string) {
  const photos = new Map<string, Uint8Array<ArrayBuffer>>();
  if (!existsSync(folder)) return photos;
  for (const file of await readdir(folder)) {
    if (!/\.(jpe?g|png|webp)$/i.test(file)) continue;
    photos.set(parse(file).name, await toDishPhoto(await readFile(`${folder}/${file}`)));
  }
  return photos;
}
/** Shrinking photos takes a while and they never change, so it happens once. */
let ready: ReturnType<typeof readPhotos> | undefined;
export const samplePhotos = () => (ready ??= readPhotos(FOLDER));

export async function addSamplePhotos(
  tx: Prisma.TransactionClient,
  photos: Awaited<ReturnType<typeof samplePhotos>>,
) {
  if (photos.size === 0) return;
  const dishes = await tx.menuItem.findMany({
    select: { id: true, name: true, restaurantId: true },
  });
  await tx.dishPhoto.createMany({
    data: dishes.flatMap(({ id: menuItemId, name, restaurantId }) => {
      const webp = photos.get(fileNameOf(name));
      return webp ? [{ restaurantId, menuItemId, webp }] : [];
    }),
  });
}

// Photos aren't in backups, so these copy them to and from a folder. Used by
// scripts/export-photos.ts and scripts/import-photos.ts.
import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import { decodePhoto, Photo, PHOTO_TYPES, toDataUri } from './photo-data';
import { PhotoStore } from './photo-store';
import { photoKeys, savePhoto } from './save-photo';

const FILE_NAME = /^car-(\d+)(-thumb)?\.(jpg|png|gif|webp)$/;

const fileName = (carId: number, suffix: string, photo: Photo) =>
  `car-${carId}${suffix}.${PHOTO_TYPES[photo.contentType]}`;

/** Writes every car's photo to `dir`. Returns the ids that couldn't be read. */
export async function exportPhotos(
  prisma: PrismaClient,
  store: PhotoStore,
  dir: string,
): Promise<{ exported: number; missing: number[] }> {
  fs.mkdirSync(dir, { recursive: true });
  const cars = await prisma.car.findMany({
    select: { id: true, image: true, photoKey: true, thumbKey: true },
    orderBy: { id: 'asc' },
  });
  let exported = 0;
  const missing: number[] = [];
  for (const car of cars) {
    // A web address is kept in the backup's car row, so there's no file.
    if (!car.photoKey && (!car.image || car.image.startsWith('http'))) continue;
    const photo = car.photoKey
      ? await store.get(car.photoKey)
      : decodePhoto(car.image!);
    if (!photo) {
      missing.push(car.id);
      continue;
    }
    fs.writeFileSync(path.join(dir, fileName(car.id, '', photo)), photo.data);
    const thumb = car.thumbKey ? await store.get(car.thumbKey) : null;
    if (thumb) {
      fs.writeFileSync(
        path.join(dir, fileName(car.id, '-thumb', thumb)),
        thumb.data,
      );
    }
    exported++;
  }
  return { exported, missing };
}

/** The photos in `dir`, by car id. */
export function readPhotoFiles(
  dir: string,
): Map<number, { image?: string; thumbnail?: string }> {
  const photos = new Map<number, { image?: string; thumbnail?: string }>();
  for (const name of fs.readdirSync(dir)) {
    const match = FILE_NAME.exec(name);
    if (!match) continue;
    const [, id, thumb, extension] = match;
    const contentType = Object.keys(PHOTO_TYPES).find(
      (type) => PHOTO_TYPES[type] === extension,
    )!;
    const data = fs.readFileSync(path.join(dir, name));
    const entry = photos.get(Number(id)) ?? {};
    entry[thumb ? 'thumbnail' : 'image'] = toDataUri({ contentType, data });
    photos.set(Number(id), entry);
  }
  return photos;
}

/**
 * Puts the photos in `dir` back on the cars with the same ids, as after
 * restoring a backup. Returns the ids with a file but no car.
 */
export async function importPhotos(
  prisma: PrismaClient,
  store: PhotoStore,
  dir: string,
): Promise<{ imported: number; unknown: number[] }> {
  let imported = 0;
  const unknown: number[] = [];
  for (const [id, { image, thumbnail }] of readPhotoFiles(dir)) {
    const car = await prisma.car.findUnique({
      where: { id },
      select: { photoKey: true, thumbKey: true },
    });
    if (!car || !image) {
      unknown.push(id);
      continue;
    }
    const data = await savePhoto(store, image, thumbnail);
    await prisma.car.update({ where: { id }, data });
    await store.delete(photoKeys(car));
    imported++;
  }
  return { imported, unknown };
}

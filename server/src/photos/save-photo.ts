import { decodePhoto } from './photo-data';
import { PhotoStore } from './photo-store';

/** The car columns that hold its photo. */
export interface PhotoColumns {
  image: string | null;
  photoKey: string | null;
  thumbKey: string | null;
}

export const NO_PHOTO: PhotoColumns = {
  image: '',
  photoKey: null,
  thumbKey: null,
};

/**
 * Stores a submitted photo and returns what to write to the car. `image` is a
 * data URI, or "" for no photo. Without a Blob store, and for web addresses,
 * the text itself goes in the car row. Throws if a Blob upload would be given
 * something that isn't a photo.
 */
export async function savePhoto(
  store: PhotoStore,
  image: string,
  thumbnail?: string,
): Promise<PhotoColumns> {
  if (!image) return NO_PHOTO;
  if (!store.enabled || image.startsWith('http')) {
    return { ...NO_PHOTO, image };
  }
  const photo = decodePhoto(image);
  const thumb = thumbnail ? decodePhoto(thumbnail) : null;
  if (!photo || (thumbnail && !thumb)) {
    throw new InvalidPhotoError();
  }
  const photoKey = await store.put(photo);
  try {
    return {
      image: null,
      photoKey,
      thumbKey: thumb ? await store.put(thumb) : null,
    };
  } catch (err) {
    await store.delete([photoKey]);
    throw err;
  }
}

export class InvalidPhotoError extends Error {
  constructor() {
    super('The photo must be a JPEG, PNG, GIF or WebP image.');
  }
}

/** The stored names a car's photo columns point at. */
export function photoKeys(car: {
  photoKey?: string | null;
  thumbKey?: string | null;
}): string[] {
  return [car.photoKey, car.thumbKey].filter((key): key is string => !!key);
}

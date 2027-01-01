// Where photos are kept: a private Vercel Blob store when one is connected,
// otherwise in the car row (local development, tests, your own server).
// See docs/decisions/0032-photos-in-vercel-blob.md.
import { del, get, put } from '@vercel/blob';
import { randomUUID } from 'crypto';
import { Photo, PHOTO_TYPES } from './photo-data';

export class PhotoStore {
  /** Vercel sets BLOB_STORE_ID; elsewhere the store's token is set by hand. */
  get enabled(): boolean {
    return !!(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
  }

  /** Stores a photo under a new name and returns the name. */
  async put({ data, contentType }: Photo): Promise<string> {
    const key = `cars/${randomUUID()}.${PHOTO_TYPES[contentType]}`;
    await put(key, data, { access: 'private', contentType });
    return key;
  }

  async get(key: string): Promise<Photo | null> {
    this.requireEnabled();
    const result = await get(key, { access: 'private' });
    if (result?.statusCode !== 200) return null;
    const { contentType } = result.blob;
    if (!(contentType in PHOTO_TYPES)) return null;
    const data = Buffer.from(await new Response(result.stream).arrayBuffer());
    return { contentType, data };
  }

  async delete(keys: string[]): Promise<void> {
    if (keys.length === 0 || !this.enabled) return;
    await del(keys);
  }

  private requireEnabled(): void {
    if (!this.enabled) {
      throw new Error(
        'This photo is in Vercel Blob, but no store is configured. Set BLOB_READ_WRITE_TOKEN.',
      );
    }
  }
}

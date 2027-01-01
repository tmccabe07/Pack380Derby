import { Photo } from './photo-data';
import { PhotoStore } from './photo-store';

/** A Blob store held in memory. */
export class FakePhotoStore extends PhotoStore {
  readonly files = new Map<string, Photo>();
  private count = 0;

  constructor(private readonly on = true) {
    super();
  }

  get enabled(): boolean {
    return this.on;
  }

  put(photo: Photo): Promise<string> {
    const key = `cars/${++this.count}`;
    this.files.set(key, photo);
    return Promise.resolve(key);
  }

  get(key: string): Promise<Photo | null> {
    return Promise.resolve(this.files.get(key) ?? null);
  }

  delete(keys: string[]): Promise<void> {
    for (const key of keys) this.files.delete(key);
    return Promise.resolve();
  }
}

import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { FakePhotoStore } from './fake-photo-store';
import { decodePhoto } from './photo-data';
import { exportPhotos, importPhotos } from './photo-files';
import { InvalidPhotoError, savePhoto } from './save-photo';

const bytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
const small = Buffer.from([0xff, 0xd8]);
const image = `data:image/jpeg;base64,${bytes.toString('base64')}`;
const thumbnail = `data:image/jpeg;base64,${small.toString('base64')}`;

describe('decodePhoto', () => {
  it('reads a data URI and its type', () => {
    expect(
      decodePhoto(`data:image/png;base64,${bytes.toString('base64')}`),
    ).toEqual({ contentType: 'image/png', data: bytes });
  });

  it('treats bare base64 as JPEG', () => {
    expect(decodePhoto(bytes.toString('base64'))).toEqual({
      contentType: 'image/jpeg',
      data: bytes,
    });
  });

  it.each([
    'data:text/html;base64,PHNjcmlwdD4=',
    'data:image/svg+xml;base64,PHN2Zz4=',
    'http://example.com/car.jpg',
    '',
  ])('refuses %j', (value) => {
    expect(decodePhoto(value)).toBeNull();
  });
});

describe('savePhoto', () => {
  it('puts the photo and thumbnail in the store, not the car', async () => {
    const store = new FakePhotoStore();
    const columns = await savePhoto(store, image, thumbnail);
    expect(columns.image).toBeNull();
    expect(store.files.get(columns.photoKey!)?.data).toEqual(bytes);
    expect(store.files.get(columns.thumbKey!)?.data).toEqual(small);
  });

  it('keeps the photo in the car without a store', async () => {
    await expect(
      savePhoto(new FakePhotoStore(false), image, thumbnail),
    ).resolves.toEqual({ image, photoKey: null, thumbKey: null });
  });

  it('clears every column for ""', async () => {
    await expect(savePhoto(new FakePhotoStore(), '')).resolves.toEqual({
      image: '',
      photoKey: null,
      thumbKey: null,
    });
  });

  it('refuses to upload something that is not a photo', async () => {
    const store = new FakePhotoStore();
    await expect(
      savePhoto(store, image, 'data:text/html;base64,PHA+'),
    ).rejects.toThrow(InvalidPhotoError);
    expect(store.files.size).toBe(0);
  });
});

describe('exporting and importing photos', () => {
  let dir: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'photos-'));
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('brings photos back from Blob onto the same cars', async () => {
    const store = new FakePhotoStore();
    const columns = await savePhoto(store, image, thumbnail);
    const source = {
      car: {
        findMany: () =>
          Promise.resolve([
            { id: 3, ...columns },
            { id: 4, image: '', photoKey: null, thumbKey: null },
          ]),
      },
    };
    await expect(
      exportPhotos(source as unknown as PrismaClient, store, dir),
    ).resolves.toEqual({ exported: 1, missing: [] });
    expect(fs.readdirSync(dir).sort()).toEqual([
      'car-3-thumb.jpg',
      'car-3.jpg',
    ]);

    const empty = new FakePhotoStore();
    const update = jest.fn();
    const target = {
      car: {
        findUnique: () =>
          Promise.resolve({ photoKey: 'cars/gone', thumbKey: null }),
        update,
      },
    };
    await expect(
      importPhotos(target as unknown as PrismaClient, empty, dir),
    ).resolves.toEqual({ imported: 1, unknown: [] });
    expect([...empty.files.values()].map((p) => p.data)).toEqual([
      bytes,
      small,
    ]);
    expect(update).toHaveBeenCalledWith({
      where: { id: 3 },
      data: { image: null, photoKey: 'cars/1', thumbKey: 'cars/2' },
    });
  });

  it('reports a file whose car is not there', async () => {
    fs.writeFileSync(path.join(dir, 'car-9.jpg'), bytes);
    const target = { car: { findUnique: () => Promise.resolve(null) } };
    await expect(
      importPhotos(
        target as unknown as PrismaClient,
        new FakePhotoStore(),
        dir,
      ),
    ).resolves.toEqual({ imported: 0, unknown: [9] });
  });
});

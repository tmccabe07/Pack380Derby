import { ConfigService } from '@nestjs/config';
import { FakePhotoStore } from '../photos/fake-photo-store';
import { PrismaService } from '../prisma/prisma.service';
import { CarPhotoService, photoVersion } from './car-photo.service';

const bytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
const photo = { contentType: 'image/jpeg', data: bytes };

describe('CarPhotoService', () => {
  const image = `data:image/jpeg;base64,${bytes.toString('base64')}`;
  const version = photoVersion(image);
  const prisma = { $queryRaw: jest.fn(), car: { findUnique: jest.fn() } };
  const store = new FakePhotoStore();
  const serviceFor = (password: string) =>
    new CarPhotoService(prisma as unknown as PrismaService, store, {
      get: () => password,
    } as unknown as ConfigService);
  const service = serviceFor('organizer');
  const link = `/api/car/1/photo?v=${version}&sig=${service.sign(1, version)}`;

  beforeEach(() => {
    jest.resetAllMocks();
    store.files.clear();
    prisma.car.findUnique.mockResolvedValue({ image });
  });

  it('adds signed links to cars with a photo and null to the rest', async () => {
    prisma.$queryRaw.mockResolvedValue([{ id: 1, url: null, version }]);
    await expect(
      service.withPhotoUrls([{ id: 1 }, { id: 2 }]),
    ).resolves.toEqual([
      { id: 1, photoUrl: link, thumbUrl: `${link}&size=thumb` },
      { id: 2, photoUrl: null, thumbUrl: null },
    ]);
  });

  it('passes a stored web address through', async () => {
    const url = 'https://example.com/car.jpg';
    prisma.$queryRaw.mockResolvedValue([{ id: 1, url, version }]);
    await expect(service.withPhotoUrl({ id: 1 })).resolves.toEqual({
      id: 1,
      photoUrl: url,
      thumbUrl: url,
    });
  });

  it('serves a photo kept in the car row', async () => {
    await expect(
      service.findPhoto(1, version, service.sign(1, version)),
    ).resolves.toEqual(photo);
  });

  it('serves the photo or thumbnail kept in the store', async () => {
    const thumb = { contentType: 'image/jpeg', data: Buffer.from([1]) };
    const photoKey = await store.put(photo);
    const thumbKey = await store.put(thumb);
    prisma.car.findUnique.mockResolvedValue({ photoKey, thumbKey });
    const v = photoVersion(photoKey);
    const sig = service.sign(1, v);
    await expect(service.findPhoto(1, v, sig)).resolves.toEqual(photo);
    await expect(service.findPhoto(1, v, sig, true)).resolves.toEqual(thumb);
  });

  it('refuses a wrong signature without reading the photo', async () => {
    for (const signature of [
      '',
      'nonsense',
      service.sign(2, version),
      serviceFor('changed').sign(1, version),
    ]) {
      await expect(
        service.findPhoto(1, version, signature),
      ).resolves.toBeNull();
    }
    expect(prisma.car.findUnique).not.toHaveBeenCalled();
  });

  it('refuses a link to a photo that has been replaced or removed', async () => {
    const signature = service.sign(1, version);
    prisma.car.findUnique.mockResolvedValue({ image: 'AAAA' });
    await expect(service.findPhoto(1, version, signature)).resolves.toBeNull();
    prisma.car.findUnique.mockResolvedValue(null);
    await expect(service.findPhoto(1, version, signature)).resolves.toBeNull();
  });
});

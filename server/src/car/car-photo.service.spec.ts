import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import {
  CarPhotoService,
  decodePhoto,
  photoVersion,
} from './car-photo.service';

const bytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
const base64 = bytes.toString('base64');

describe('decodePhoto', () => {
  it('reads a data URI and its type', () => {
    expect(decodePhoto(`data:image/png;base64,${base64}`)).toEqual({
      contentType: 'image/png',
      data: bytes,
    });
  });

  it('treats bare base64 as JPEG', () => {
    expect(decodePhoto(base64)).toEqual({
      contentType: 'image/jpeg',
      data: bytes,
    });
  });

  it.each([
    'data:text/html;base64,PHNjcmlwdD4=',
    'data:image/svg+xml;base64,PHN2Zz4=',
    'http://example.com/car.jpg',
    '',
  ])('refuses %j', (image) => {
    expect(decodePhoto(image)).toBeNull();
  });
});

describe('CarPhotoService', () => {
  const image = `data:image/jpeg;base64,${base64}`;
  const version = photoVersion(image);
  const prisma = { $queryRaw: jest.fn(), car: { findUnique: jest.fn() } };
  const serviceFor = (password: string) =>
    new CarPhotoService(
      prisma as unknown as PrismaService,
      { get: () => password } as unknown as ConfigService,
    );
  const service = serviceFor('organizer');

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.car.findUnique.mockResolvedValue({ image });
  });

  it('adds a signed link to cars with a photo and null to the rest', async () => {
    prisma.$queryRaw.mockResolvedValue([{ id: 1, url: null, version }]);
    await expect(
      service.withPhotoUrls([{ id: 1 }, { id: 2 }]),
    ).resolves.toEqual([
      {
        id: 1,
        photoUrl: `/api/car/1/photo?v=${version}&sig=${service.sign(1, version)}`,
      },
      { id: 2, photoUrl: null },
    ]);
  });

  it('passes a stored web address through', async () => {
    const url = 'https://example.com/car.jpg';
    prisma.$queryRaw.mockResolvedValue([{ id: 1, url, version }]);
    await expect(service.withPhotoUrl({ id: 1 })).resolves.toEqual({
      id: 1,
      photoUrl: url,
    });
  });

  it('serves the photo a signed link points to', async () => {
    await expect(
      service.findPhoto(1, version, service.sign(1, version)),
    ).resolves.toEqual({ contentType: 'image/jpeg', data: bytes });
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

import { BadRequestException } from '@nestjs/common';
import { FakePhotoStore } from '../photos/fake-photo-store';
import { PrismaService } from '../prisma/prisma.service';
import { CarService } from './car.service';

// What saving and deleting cars does to the photos in Blob (#111).
describe('CarService photo storage', () => {
  const image = 'data:image/jpeg;base64,/9j/4A==';
  const prisma = {
    car: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };
  let store: FakePhotoStore;
  let service: CarService;

  beforeEach(async () => {
    jest.resetAllMocks();
    store = new FakePhotoStore();
    service = new CarService(prisma as unknown as PrismaService, store);
    const photo = { contentType: 'image/jpeg', data: Buffer.from([1]) };
    const photoKey = await store.put(photo);
    prisma.car.findUnique.mockResolvedValue({ photoKey, thumbKey: null });
  });

  it('deletes the old photo once the new one is saved', async () => {
    await service.update(1, { image });
    expect([...store.files.keys()]).toEqual(['cars/2']);
    expect(prisma.car.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { image: null, photoKey: 'cars/2', thumbKey: null },
    });
  });

  it('leaves the photo alone when none is sent', async () => {
    await service.update(1, { name: 'Renamed' });
    expect([...store.files.keys()]).toEqual(['cars/1']);
    expect(prisma.car.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { name: 'Renamed' },
    });
  });

  it('keeps the old photo and drops the new one if saving fails', async () => {
    prisma.car.update.mockRejectedValue(new Error('database down'));
    await expect(service.update(1, { image })).rejects.toThrow('database down');
    expect([...store.files.keys()]).toEqual(['cars/1']);
  });

  it('drops the uploaded photo if the car cannot be created', async () => {
    prisma.car.create.mockRejectedValue(new Error('no such racer'));
    await expect(
      service.create({
        name: 'Car',
        weight: 5,
        racerId: 9,
        carNumber: 1,
        image,
      }),
    ).rejects.toThrow('no such racer');
    expect([...store.files.keys()]).toEqual(['cars/1']);
  });

  it('deletes the photo with the car', async () => {
    await service.remove(1);
    expect(store.files.size).toBe(0);
  });

  it('rejects a file that is not a photo', async () => {
    await expect(
      service.update(1, { image: 'data:text/html;base64,PHA+' }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.car.update).not.toHaveBeenCalled();
  });
});

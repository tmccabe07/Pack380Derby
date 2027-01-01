import { CarRecord } from './car-record';
import { Test, TestingModule } from '@nestjs/testing';
import { CarService } from './car.service';
import { PhotoStore } from '../photos/photo-store';
import { Prisma } from '@prisma/client';
import { ConflictException } from '@nestjs/common';
import { CreateCarDto } from './dto/create-car.dto';
import { UpdateCarDto } from './dto/update-car.dto';
import { PrismaService } from '../prisma/prisma.service';

describe('CarService', () => {
  let service: CarService;

  const mockCar: CarRecord = {
    id: 1,
    carNumber: 1,
    name: 'Test Car',
    weight: 5,
    racerId: 1,
    year: 2024,
  };

  // Without a Blob store the photo stays in the car row.
  const noBlob = { photoKey: null, thumbKey: null };

  const mockPrismaService = {
    car: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CarService,
        PhotoStore,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
      ],
    }).compile();

    service = module.get<CarService>(CarService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should create a new car', async () => {
      const createCarDto: CreateCarDto = {
        name: 'Test Car',
        weight: 5,
        racerId: 1,
        year: 2024,
        image: 'string',
      };

      mockPrismaService.car.findMany.mockResolvedValue([]);
      mockPrismaService.car.create.mockResolvedValue(mockCar);

      const result = await service.create(createCarDto);

      expect(mockPrismaService.car.create).toHaveBeenCalledWith({
        data: { ...createCarDto, ...noBlob, carNumber: 1 },
      });
      expect(result).toEqual(mockCar);
    });

    const dto: CreateCarDto = {
      name: 'Test Car',
      weight: 5,
      racerId: 1,
      image: 'string',
    };
    const numberConflict = () =>
      new Prisma.PrismaClientKnownRequestError('Unique constraint', {
        code: 'P2002',
        clientVersion: 'test',
        meta: { target: ['carNumber'] },
      });

    it.each([
      [[], 1],
      [[1, 2, 3], 4],
      // A number freed by a deleted car is reused, lowest first.
      [[1, 3, 4], 2],
      [[2, 3], 1],
    ])(
      'with numbers %j taken gives the new car %i',
      async (taken, expected) => {
        mockPrismaService.car.findMany.mockResolvedValue(
          taken.map((carNumber) => ({ carNumber })),
        );
        mockPrismaService.car.create.mockResolvedValue(mockCar);

        await service.create(dto);

        expect(mockPrismaService.car.create).toHaveBeenCalledWith({
          data: { ...dto, ...noBlob, carNumber: expected },
        });
      },
    );

    it('picks again when another check-in takes the number first', async () => {
      mockPrismaService.car.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ carNumber: 1 }]);
      mockPrismaService.car.create
        .mockRejectedValueOnce(numberConflict())
        .mockResolvedValueOnce(mockCar);

      await service.create(dto);

      expect(mockPrismaService.car.create).toHaveBeenLastCalledWith({
        data: { ...dto, ...noBlob, carNumber: 2 },
      });
    });

    it('uses an organizer-chosen number and rejects one already in use', async () => {
      mockPrismaService.car.create.mockResolvedValueOnce(mockCar);
      await service.create({ ...dto, carNumber: 7 });
      expect(mockPrismaService.car.create).toHaveBeenCalledWith({
        data: { ...dto, ...noBlob, carNumber: 7 },
      });

      mockPrismaService.car.create.mockRejectedValueOnce(numberConflict());
      mockPrismaService.car.findMany.mockResolvedValueOnce([
        { carNumber: 1 },
        { carNumber: 2 },
        { carNumber: 7 },
      ]);
      await expect(service.create({ ...dto, carNumber: 7 })).rejects.toThrow(
        new ConflictException(
          'Car number 7 is already in use. The lowest free number is 3.',
        ),
      );
    });

    it('does not turn other unique violations into number conflicts', async () => {
      mockPrismaService.car.findMany.mockResolvedValue([]);
      mockPrismaService.car.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint', {
          code: 'P2002',
          clientVersion: 'test',
          meta: { target: ['racerId'] },
        }),
      );
      await expect(service.create(dto)).rejects.toThrow('Unique constraint');
    });

    it('should handle database errors during creation', async () => {
      const createCarDto: CreateCarDto = {
        name: 'Test Car',
        weight: 5,
        racerId: 1,
        year: 2024,
        image: 'string',
      };

      mockPrismaService.car.create.mockRejectedValue(
        new Error('Database error'),
      );

      await expect(service.create(createCarDto)).rejects.toThrow(
        'Database error',
      );
    });
  });

  describe('update', () => {
    it('names the lowest free number when the new one is taken', async () => {
      mockPrismaService.car.findUnique.mockResolvedValue(mockCar);
      mockPrismaService.car.update.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('Unique constraint', {
          code: 'P2002',
          clientVersion: 'test',
          meta: { target: ['carNumber'] },
        }),
      );
      mockPrismaService.car.findMany.mockResolvedValueOnce([
        { carNumber: 1 },
        { carNumber: 3 },
      ]);

      await expect(service.update(1, { carNumber: 3 })).rejects.toThrow(
        'Car number 3 is already in use. The lowest free number is 2.',
      );
    });
  });

  describe('findAll', () => {
    it('should return an array of cars', async () => {
      const cars = [mockCar];
      mockPrismaService.car.findMany.mockResolvedValue(cars);

      const result = await service.findAll();

      expect(mockPrismaService.car.findMany).toHaveBeenCalled();
      expect(result).toEqual(cars);
    });

    it('should return empty array when no cars exist', async () => {
      mockPrismaService.car.findMany.mockResolvedValue([]);

      const result = await service.findAll();

      expect(result).toEqual([]);
    });
  });

  describe('findOne', () => {
    it('should return a car by id', async () => {
      mockPrismaService.car.findUnique.mockResolvedValue(mockCar);

      const result = await service.findOne(1);

      expect(mockPrismaService.car.findUnique).toHaveBeenCalledWith({
        where: { id: 1 },
        include: { racer: true },
      });
      expect(result).toEqual(mockCar);
    });

    // The service returns null for a missing car; CarController turns that
    // into a 404 (covered in car.controller.spec.ts).
    it('should return null when car not found', async () => {
      mockPrismaService.car.findUnique.mockResolvedValue(null);

      await expect(service.findOne(999)).resolves.toBeNull();
    });
  });

  describe('update', () => {
    it('should update a car', async () => {
      const updateCarDto: UpdateCarDto = {
        name: 'Updated Car',
        weight: 4.8,
      };
      const updatedCar = { ...mockCar, ...updateCarDto };

      mockPrismaService.car.findUnique.mockResolvedValue(mockCar);
      mockPrismaService.car.update.mockResolvedValue(updatedCar);

      const result = await service.update(1, updateCarDto);

      expect(mockPrismaService.car.findUnique).toHaveBeenCalledWith({
        where: { id: 1 },
        select: { photoKey: true, thumbKey: true },
      });
      expect(mockPrismaService.car.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: updateCarDto,
      });
      expect(result).toEqual(updatedCar);
    });

    it('should return null and not update when car not found', async () => {
      const updateCarDto: UpdateCarDto = { name: 'Updated Car' };

      mockPrismaService.car.findUnique.mockResolvedValue(null);

      await expect(service.update(999, updateCarDto)).resolves.toBeNull();
      expect(mockPrismaService.car.update).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('should remove a car', async () => {
      mockPrismaService.car.findUnique.mockResolvedValue(mockCar);
      mockPrismaService.car.delete.mockResolvedValue(mockCar);

      await service.remove(1);

      expect(mockPrismaService.car.findUnique).toHaveBeenCalledWith({
        where: { id: 1 },
        select: { photoKey: true, thumbKey: true },
      });
      expect(mockPrismaService.car.delete).toHaveBeenCalledWith({
        where: { id: 1 },
      });
    });

    it('should return null and not delete when car not found', async () => {
      mockPrismaService.car.findUnique.mockResolvedValue(null);

      await expect(service.remove(999)).resolves.toBeNull();
      expect(mockPrismaService.car.delete).not.toHaveBeenCalled();
    });
  });
});

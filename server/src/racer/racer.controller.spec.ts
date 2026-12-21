import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { RacerController } from './racer.controller';
import { RacerService } from './racer.service';
import { BadRequestException } from '@nestjs/common';
import { UpdateRacerDto } from './dto/update-racer.dto';

describe('RacerController', () => {
  let controller: RacerController;
  const racer = {
    id: 1,
    name: 'Test Racer',
    den: 'Wolf',
    rank: 'wolf',
    racerType: 'cub',
  };
  const racerService = {
    findOne: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    importRacersFromCSV: jest.fn(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [RacerController],
      providers: [{ provide: RacerService, useValue: racerService }],
    }).compile();

    controller = module.get<RacerController>(RacerController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  // The service returns null for a missing racer; the controller turns that
  // into a 404.
  describe('findOne', () => {
    it('returns the racer', async () => {
      racerService.findOne.mockResolvedValue(racer);
      await expect(controller.findOne(1)).resolves.toEqual(racer);
      expect(racerService.findOne).toHaveBeenCalledWith(1);
    });

    it('throws NotFoundException when the racer does not exist', async () => {
      racerService.findOne.mockResolvedValue(null);
      await expect(controller.findOne(999)).rejects.toThrow(
        new NotFoundException('Racer with 999 does not exist.'),
      );
    });
  });

  describe('update', () => {
    // The DTO declares its fields as required, but PATCH bodies are partial.
    const changes = { den: 'Bear' } as UpdateRacerDto;

    it('returns the updated racer', async () => {
      racerService.update.mockResolvedValue(racer);
      await expect(controller.update(1, changes)).resolves.toEqual(racer);
      expect(racerService.update).toHaveBeenCalledWith(1, changes);
    });

    it('throws NotFoundException when the racer does not exist', async () => {
      racerService.update.mockResolvedValue(null);
      await expect(controller.update(999, changes)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('remove', () => {
    it('returns the deleted racer', async () => {
      racerService.remove.mockResolvedValue(racer);
      await expect(controller.remove(1)).resolves.toEqual(racer);
    });

    it('throws NotFoundException when the racer does not exist', async () => {
      racerService.remove.mockResolvedValue(null);
      await expect(controller.remove(999)).rejects.toThrow(NotFoundException);
    });
  });

  describe('importRacers', () => {
    const file = (mimetype: string, originalname = 'roster.csv') =>
      ({
        mimetype,
        originalname,
        buffer: Buffer.from('x'),
      }) as Express.Multer.File;

    it('accepts text/csv', async () => {
      racerService.importRacersFromCSV.mockResolvedValue({
        success: 1,
        failed: 0,
        errors: [],
      });
      await expect(controller.importRacers(file('text/csv'))).resolves.toEqual({
        success: 1,
        failed: 0,
        errors: [],
      });
    });

    it('accepts a .csv labelled application/vnd.ms-excel (Windows browsers)', async () => {
      racerService.importRacersFromCSV.mockResolvedValue({
        success: 1,
        failed: 0,
        errors: [],
      });
      await controller.importRacers(file('application/vnd.ms-excel'));
      expect(racerService.importRacersFromCSV).toHaveBeenCalled();
    });

    it('rejects other files', async () => {
      await expect(
        controller.importRacers(file('image/png', 'car.png')),
      ).rejects.toThrow(BadRequestException);
    });
  });
});

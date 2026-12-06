import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { RaceController } from './race.controller';
import { RaceService } from './race.service';

describe('RaceController', () => {
  let controller: RaceController;
  const race = {
    id: 1,
    raceName: 'preliminary',
    raceType: 10,
    racerType: 'cub',
    numLanes: 4,
  };
  const raceService = {
    findOne: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    findHeatsForRace: jest.fn(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [RaceController],
      providers: [{ provide: RaceService, useValue: raceService }],
    }).compile();

    controller = module.get<RaceController>(RaceController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  // The service returns null for a missing race; the controller turns that
  // into a 404, like the car, racer and heat-lane controllers.
  describe('findOne', () => {
    it('returns the race', async () => {
      raceService.findOne.mockResolvedValue(race);
      await expect(controller.findOne('1')).resolves.toEqual(race);
      expect(raceService.findOne).toHaveBeenCalledWith(1);
    });

    it('throws NotFoundException when the race does not exist', async () => {
      raceService.findOne.mockResolvedValue(null);
      await expect(controller.findOne('999')).rejects.toThrow(
        new NotFoundException('Race with 999 does not exist.'),
      );
    });
  });

  describe('update', () => {
    it('returns the updated race', async () => {
      raceService.update.mockResolvedValue(race);
      await expect(controller.update('1', { raceType: 20 })).resolves.toEqual(
        race,
      );
      expect(raceService.update).toHaveBeenCalledWith(1, { raceType: 20 });
    });

    it('throws NotFoundException when the race does not exist', async () => {
      raceService.update.mockResolvedValue(null);
      await expect(controller.update('999', {})).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('remove', () => {
    it('returns the deleted race', async () => {
      raceService.remove.mockResolvedValue(race);
      await expect(controller.remove('1')).resolves.toEqual(race);
    });

    it('throws NotFoundException when the race does not exist', async () => {
      raceService.remove.mockResolvedValue(null);
      await expect(controller.remove('999')).rejects.toThrow(NotFoundException);
    });
  });

  describe('findHeatsForRace', () => {
    it('returns the heats for the race', async () => {
      const heats = [{ id: 1, raceId: 1, heatId: 1, lane: 1 }];
      raceService.findOne.mockResolvedValue(race);
      raceService.findHeatsForRace.mockResolvedValue(heats);
      await expect(controller.findHeatsForRace(1)).resolves.toEqual(heats);
      expect(raceService.findHeatsForRace).toHaveBeenCalledWith(1);
    });

    it('throws NotFoundException and skips the heat lookup when the race does not exist', async () => {
      raceService.findOne.mockResolvedValue(null);
      await expect(controller.findHeatsForRace(999)).rejects.toThrow(
        new NotFoundException('Race with ID 999 does not exist.'),
      );
      expect(raceService.findHeatsForRace).not.toHaveBeenCalled();
    });
  });
});

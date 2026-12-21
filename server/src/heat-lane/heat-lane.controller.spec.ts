import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { HeatLaneController } from './heat-lane.controller';
import { HeatLaneService } from './heat-lane.service';

describe('HeatLaneController', () => {
  let controller: HeatLaneController;
  const heatLane = {
    id: 1,
    lane: 2,
    result: null,
    carId: 3,
    heatId: 1,
    raceId: 1,
    raceType: 10,
    racerType: 'cub',
  };
  const heatLaneService = {
    findOne: jest.fn(),
    update: jest.fn(),
    updateResult: jest.fn(),
    remove: jest.fn(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HeatLaneController],
      providers: [{ provide: HeatLaneService, useValue: heatLaneService }],
    }).compile();

    controller = module.get<HeatLaneController>(HeatLaneController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  // The service returns null for a missing heat lane; the controller turns
  // that into a 404.
  describe('findOne', () => {
    it('returns the heat lane', async () => {
      heatLaneService.findOne.mockResolvedValue(heatLane);
      await expect(controller.findOne(1)).resolves.toEqual(heatLane);
      expect(heatLaneService.findOne).toHaveBeenCalledWith(1);
    });

    it('throws NotFoundException when the heat lane does not exist', async () => {
      heatLaneService.findOne.mockResolvedValue(null);
      await expect(controller.findOne(999)).rejects.toThrow(
        new NotFoundException('HeatLane with 999 does not exist.'),
      );
    });
  });

  describe('update', () => {
    it('returns the updated heat lane', async () => {
      heatLaneService.update.mockResolvedValue(heatLane);
      await expect(controller.update(1, { lane: 2 })).resolves.toEqual(
        heatLane,
      );
      expect(heatLaneService.update).toHaveBeenCalledWith(1, { lane: 2 });
    });

    it('throws NotFoundException when the heat lane does not exist', async () => {
      heatLaneService.update.mockResolvedValue(null);
      await expect(controller.update(999, {})).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('updateResult', () => {
    it('returns the updated heat lane', async () => {
      heatLaneService.updateResult.mockResolvedValue({
        ...heatLane,
        result: 1,
      });
      await expect(controller.updateResult(1, 1)).resolves.toEqual({
        ...heatLane,
        result: 1,
      });
      expect(heatLaneService.updateResult).toHaveBeenCalledWith(1, 1);
    });

    it('throws NotFoundException when the heat lane does not exist', async () => {
      heatLaneService.updateResult.mockResolvedValue(null);
      await expect(controller.updateResult(999, 1)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('remove', () => {
    it('returns the deleted heat lane', async () => {
      heatLaneService.remove.mockResolvedValue(heatLane);
      await expect(controller.remove(1)).resolves.toEqual(heatLane);
    });

    it('throws NotFoundException when the heat lane does not exist', async () => {
      heatLaneService.remove.mockResolvedValue(null);
      await expect(controller.remove(999)).rejects.toThrow(NotFoundException);
    });
  });
});

import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CurrentHeatService } from './current-heat.service';

/** Heat 0 of race 4 has two cars; nothing else exists. */
function lanesFor(raceId: number, heatId: number) {
  if (raceId !== 4 || heatId !== 0) return [];
  return [1, 2].map((lane) => ({
    id: 100 + lane,
    lane,
    carId: 10 + lane,
    result: lane === 1 ? 2 : null,
    raceId,
    heatId,
    raceType: 10,
    racerType: 'cub',
    race: { raceName: 'Cub prelim' },
    car: { name: `Car ${10 + lane}`, racer: { name: `Racer ${10 + lane}` } },
  }));
}

function setup(
  pointer: {
    currentRaceId: number | null;
    currentHeatId: number | null;
  } | null,
) {
  let row = pointer;
  const prisma = {
    competitionConfig: {
      findUnique: jest.fn(() => Promise.resolve(row)),
      update: jest.fn(
        ({
          data,
        }: {
          data: { currentRaceId: number; currentHeatId: number };
        }) => {
          row = { ...row, ...data };
          return Promise.resolve(row);
        },
      ),
    },
    heatLane: {
      findMany: jest.fn(
        ({ where }: { where: { raceId: number; heatId: number } }) =>
          Promise.resolve(lanesFor(where.raceId, where.heatId)),
      ),
    },
  };
  const service = new CurrentHeatService(prisma as unknown as PrismaService);
  return { service, prisma };
}

const heat4 = {
  raceId: 4,
  heatId: 0,
  raceName: 'Cub prelim',
  raceType: 10,
  racerType: 'cub',
  lanes: [
    { lane: 1, carId: 11, carName: 'Car 11', racerName: 'Racer 11', result: 2 },
    {
      lane: 2,
      carId: 12,
      carName: 'Car 12',
      racerName: 'Racer 12',
      result: null,
    },
  ],
};

describe('CurrentHeatService (#88)', () => {
  it('is null before any heat has been set', async () => {
    const { service } = setup({ currentRaceId: null, currentHeatId: null });
    expect(await service.get()).toBeNull();
  });

  it('describes the current heat with its cars in lane order', async () => {
    const { service } = setup({ currentRaceId: 4, currentHeatId: 0 });
    expect(await service.get()).toEqual(heat4);
  });

  it('is null when the current heat no longer exists', async () => {
    const { service } = setup({ currentRaceId: 9, currentHeatId: 0 });
    expect(await service.get()).toBeNull();
  });

  it('moves the pointer to an existing heat', async () => {
    const { service, prisma } = setup({
      currentRaceId: null,
      currentHeatId: null,
    });
    expect(await service.set(4, 0)).toEqual(heat4);
    expect(prisma.competitionConfig.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { currentRaceId: 4, currentHeatId: 0 },
    });
    expect(await service.get()).toEqual(heat4);
  });

  it('refuses a heat that does not exist and leaves the pointer alone', async () => {
    const { service, prisma } = setup({ currentRaceId: 4, currentHeatId: 0 });
    await expect(service.set(4, 7)).rejects.toThrow(
      new NotFoundException('Race 4 has no heat 8.'),
    );
    expect(prisma.competitionConfig.update).not.toHaveBeenCalled();
  });
});

import { BadRequestException } from '@nestjs/common';
import { PublicationService } from './publication.service';
import { findBestOfTheRest } from '../results/best-of-the-rest.query';

jest.mock('../results/best-of-the-rest.query');
const mockBest = jest.mocked(findBestOfTheRest);
/** The cars returned for every rank; one car means no tie. */
const bestCars = (ids: number[]) =>
  mockBest.mockImplementation((_prisma, rank) =>
    Promise.resolve(
      ids.map((carId) => ({ carId, rank, raceType: 20, totalPlace: 300 })),
    ),
  );

beforeEach(() => bestCars([1]));

function setup(
  opts: {
    published?: string[];
    raceExists?: boolean;
    unscored?: number;
    nextStep?: string;
    picks?: Record<string, number>;
  } = {},
) {
  const update = jest.fn().mockResolvedValue({});
  const prisma = {
    competitionConfig: {
      findUnique: jest.fn().mockResolvedValue({
        publishedResults: opts.published ?? [],
        bestOfTheRestWinners: opts.picks ?? {},
      }),
      update,
    },
    race: {
      findFirst: jest
        .fn()
        .mockResolvedValue(opts.raceExists === false ? null : { id: 1 }),
    },
  };
  const races = {
    findUnscoredHeats: jest
      .fn()
      .mockResolvedValue(
        Array.from({ length: opts.unscored ?? 0 }, (_, i) => ({ heatId: i })),
      ),
    getFinalStatus: jest
      .fn()
      .mockResolvedValue({ nextStep: opts.nextStep ?? 'done' }),
  };
  const service = new PublicationService(prisma as never, races as never);
  return { service, update };
}

describe('PublicationService.set', () => {
  it('publishes a settled final', async () => {
    const { service, update } = setup();
    await service.set('cub', 30, true);
    expect(update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { publishedResults: ['cub:30'] },
    });
  });

  it('refuses while heats are unscored', async () => {
    const { service, update } = setup({ unscored: 2 });
    await expect(service.set('cub', 20, true)).rejects.toThrow(
      /2 unscored heats/,
    );
    expect(update).not.toHaveBeenCalled();
  });

  it('refuses a final whose ties need a run-off', async () => {
    const { service } = setup({ nextStep: 'create-runoff' });
    await expect(service.set('cub', 30, true)).rejects.toThrow(/run-off/);
  });

  it('refuses a round that does not exist yet', async () => {
    const { service } = setup({ raceExists: false });
    await expect(service.set('adult', 30, true)).rejects.toThrow(
      /hasn't been created/,
    );
  });

  it('always allows unpublishing, even with unscored heats', async () => {
    const { service, update } = setup({
      published: ['cub:30', 'cub:20'],
      unscored: 1,
    });
    await service.set('cub', 30, false);
    expect(update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { publishedResults: ['cub:20'] },
    });
  });

  it('rejects the preliminary and unknown divisions', async () => {
    const { service } = setup();
    await expect(service.set('cub', 10, true)).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.set('wolf', 30, true)).rejects.toThrow(
      BadRequestException,
    );
  });
});

describe('PublicationService.setBestOfTheRest', () => {
  it('publishes once the cub rounds are settled', async () => {
    const { service, update } = setup();
    await service.setBestOfTheRest(true);
    expect(update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { publishedResults: ['cub:best'] },
    });
  });

  it('refuses while a cub round has unscored heats', async () => {
    const { service, update } = setup({ unscored: 1 });
    await expect(service.setBestOfTheRest(true)).rejects.toThrow(/unscored/);
    expect(update).not.toHaveBeenCalled();
  });

  it('unpublishes without checks and keeps the other keys', async () => {
    const { service, update } = setup({
      published: ['cub:best', 'cub:30'],
      unscored: 1,
    });
    await service.setBestOfTheRest(false);
    expect(update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { publishedResults: ['cub:30'] },
    });
  });
});

describe('Best of the Rest ties', () => {
  it('refuses to publish while a rank is tied with no winner chosen', async () => {
    bestCars([11, 17]);
    const { service, update } = setup();
    await expect(service.setBestOfTheRest(true)).rejects.toThrow(
      /have ties for Best of the Rest/,
    );
    expect(update).not.toHaveBeenCalled();
  });

  it('publishes once every tie has a chosen winner', async () => {
    bestCars([11, 17]);
    const { service, update } = setup({
      picks: { lion: 11, tiger: 11, wolf: 17, bear: 17, webelos: 11, aol: 11 },
    });
    await service.setBestOfTheRest(true);
    expect(update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { publishedResults: ['cub:best'] },
    });
  });

  it('saves a winner only from the tied cars', async () => {
    bestCars([11, 17]);
    const { service, update } = setup();
    await service.setBestOfTheRestWinner('wolf', 17);
    expect(update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { bestOfTheRestWinners: { wolf: 17 } },
    });
    await expect(service.setBestOfTheRestWinner('wolf', 5)).rejects.toThrow(
      /isn't tied/,
    );
  });

  it('clears a choice with null and rejects non-cub ranks', async () => {
    const { service, update } = setup({ picks: { wolf: 17, bear: 3 } });
    await service.setBestOfTheRestWinner('wolf', null);
    expect(update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { bestOfTheRestWinners: { bear: 3 } },
    });
    await expect(service.setBestOfTheRestWinner('adult', 1)).rejects.toThrow(
      BadRequestException,
    );
  });
});

import { BadRequestException } from '@nestjs/common';
import { PublicationService } from './publication.service';

function setup(
  opts: {
    published?: string[];
    raceExists?: boolean;
    unscored?: number;
    nextStep?: string;
  } = {},
) {
  const update = jest.fn().mockResolvedValue({});
  const prisma = {
    competitionConfig: {
      findUnique: jest
        .fn()
        .mockResolvedValue({ publishedResults: opts.published ?? [] }),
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

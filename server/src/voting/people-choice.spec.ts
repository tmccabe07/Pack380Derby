import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { VotingService, pickWinner } from './voting.service';
import { CarPhotoService } from '../car/car-photo.service';
import { PrismaService } from '../prisma/prisma.service';

// People's Choice (#189): ties, winner override and publishing.
describe("People's Choice", () => {
  let service: VotingService;

  const category = {
    id: 1,
    name: 'Best Design',
    description: null,
    published: false,
    winnerCarId: null,
    winnerNote: null,
  };

  const prisma = {
    voteCategory: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    vote: { groupBy: jest.fn() },
    car: { findUnique: jest.fn() },
  };

  // vote.groupBy returns one row per car, already sorted high to low.
  const votes = (...totals: number[]) =>
    prisma.vote.groupBy.mockResolvedValue(
      totals.map((t, i) => ({ carId: i + 10, _sum: { score: t } })),
    );

  beforeEach(async () => {
    jest.resetAllMocks();
    prisma.car.findUnique.mockImplementation(
      ({ where }: { where: { id: number } }) =>
        Promise.resolve({
          id: where.id,
          name: `Car ${where.id}`,
          racer: { name: `Racer ${where.id}` },
        }),
    );
    prisma.voteCategory.update.mockImplementation(
      ({ data }: { data: object }) => Promise.resolve({ ...category, ...data }),
    );
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VotingService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: CarPhotoService,
          useValue: { photoUrls: () => Promise.resolve(new Map()) },
        },
      ],
    }).compile();
    service = module.get(VotingService);
  });

  describe('pickWinner', () => {
    it('has no winner and no tie without votes', () => {
      expect(pickWinner([])).toEqual({ tie: false, computedWinnerCarId: null });
    });
    it('picks the top car', () => {
      expect(
        pickWinner([
          { carId: 1, totalScore: 5 },
          { carId: 2, totalScore: 4 },
        ]),
      ).toEqual({ tie: false, computedWinnerCarId: 1 });
    });
    it('flags a tie for first and names no winner', () => {
      expect(
        pickWinner([
          { carId: 1, totalScore: 5 },
          { carId: 2, totalScore: 5 },
          { carId: 3, totalScore: 1 },
        ]),
      ).toEqual({ tie: true, computedWinnerCarId: null });
    });
    it('ignores a tie below first place', () => {
      expect(
        pickWinner([
          { carId: 1, totalScore: 5 },
          { carId: 2, totalScore: 2 },
          { carId: 3, totalScore: 2 },
        ]).tie,
      ).toBe(false);
    });
  });

  describe('getResultsForOrganizer', () => {
    it('reports a tie with no winner until the organizer picks one', async () => {
      prisma.voteCategory.findMany.mockResolvedValue([category]);
      votes(3, 3);
      const [result] = await service.getResultsForOrganizer();
      expect(result.tie).toBe(true);
      expect(result.winnerCarId).toBeNull();
    });

    it('uses the override over the vote count', async () => {
      prisma.voteCategory.findMany.mockResolvedValue([
        { ...category, winnerCarId: 11, winnerNote: 'Duplicate ballots' },
      ]);
      votes(5, 2);
      const [result] = await service.getResultsForOrganizer();
      expect(result.computedWinnerCarId).toBe(10);
      expect(result.overrideCarId).toBe(11);
      expect(result.winnerCarId).toBe(11);
    });
  });

  describe('getPublishedWinners', () => {
    it('returns nothing for unpublished categories', async () => {
      prisma.voteCategory.findMany.mockResolvedValue([category]);
      votes(5, 2);
      await expect(service.getPublishedWinners()).resolves.toEqual([]);
    });

    it('returns only the winner, with no vote counts, once published', async () => {
      prisma.voteCategory.findMany.mockResolvedValue([
        { ...category, published: true },
      ]);
      votes(5, 2);
      const winners = await service.getPublishedWinners();
      expect(winners).toEqual([
        {
          categoryId: 1,
          categoryName: 'Best Design',
          carId: 10,
          carName: 'Car 10',
          carPhotoUrl: null,
          racerName: 'Racer 10',
        },
      ]);
    });

    it('publishes the overridden car, not the vote leader', async () => {
      prisma.voteCategory.findMany.mockResolvedValue([
        { ...category, published: true, winnerCarId: 11 },
      ]);
      votes(5, 2);
      const [winner] = await service.getPublishedWinners();
      expect(winner.carId).toBe(11);
    });

    it('skips a published category that has no winner', async () => {
      prisma.voteCategory.findMany.mockResolvedValue([
        { ...category, published: true },
      ]);
      votes(3, 3);
      await expect(service.getPublishedWinners()).resolves.toEqual([]);
    });
  });

  describe('setPublished', () => {
    it('refuses to publish a tie with no override', async () => {
      prisma.voteCategory.findUnique.mockResolvedValue(category);
      votes(4, 4);
      await expect(service.setPublished(1, true)).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.voteCategory.update).not.toHaveBeenCalled();
    });

    it('refuses to publish a category with no votes and no override', async () => {
      prisma.voteCategory.findUnique.mockResolvedValue(category);
      prisma.vote.groupBy.mockResolvedValue([]);
      await expect(service.setPublished(1, true)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('publishes a tie once the organizer has picked a winner', async () => {
      prisma.voteCategory.findUnique.mockResolvedValue({
        ...category,
        winnerCarId: 10,
      });
      await service.setPublished(1, true);
      expect(prisma.voteCategory.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { published: true },
      });
    });

    it('publishes a clear winner', async () => {
      prisma.voteCategory.findUnique.mockResolvedValue(category);
      votes(5, 2);
      await service.setPublished(1, true);
      expect(prisma.voteCategory.update).toHaveBeenCalled();
    });

    it('always allows unpublishing', async () => {
      prisma.voteCategory.findUnique.mockResolvedValue({
        ...category,
        published: true,
      });
      await service.setPublished(1, false);
      expect(prisma.vote.groupBy).not.toHaveBeenCalled();
      expect(prisma.voteCategory.update).toHaveBeenCalled();
    });

    it('404s for a missing category', async () => {
      prisma.voteCategory.findUnique.mockResolvedValue(null);
      await expect(service.setPublished(9, true)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('winner override', () => {
    it('stores the car and a trimmed note', async () => {
      prisma.voteCategory.findUnique.mockResolvedValue(category);
      await service.setWinnerOverride(1, 11, '  Ballot stuffing  ');
      expect(prisma.voteCategory.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { winnerCarId: 11, winnerNote: 'Ballot stuffing' },
      });
    });

    it('rejects an unknown car', async () => {
      prisma.voteCategory.findUnique.mockResolvedValue(category);
      prisma.car.findUnique.mockResolvedValue(null);
      await expect(service.setWinnerOverride(1, 99)).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.voteCategory.update).not.toHaveBeenCalled();
    });

    it('clearing returns to the vote count', async () => {
      prisma.voteCategory.findUnique.mockResolvedValue({
        ...category,
        winnerCarId: 11,
      });
      await service.clearWinnerOverride(1);
      expect(prisma.voteCategory.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { winnerCarId: null, winnerNote: null },
      });
    });
  });
});

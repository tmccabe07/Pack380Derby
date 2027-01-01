import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CarPhotoService } from '../car/car-photo.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateVoteDto } from './dto/create-vote.dto';
import { CreateVoteCategoryDto } from './dto/create-vote-category.dto';
import { UpdateVoteCategoryDto } from './dto/update-vote-category.dto';
import { Vote, VoteCategory } from '@prisma/client';

@Injectable()
export class VotingService {
  constructor(
    private prisma: PrismaService,
    private photos: CarPhotoService,
  ) {}

  async createCategory(
    createVoteCategoryDto: CreateVoteCategoryDto,
  ): Promise<VoteCategory> {
    return await this.prisma.voteCategory.create({
      data: createVoteCategoryDto,
    });
  }

  // Readable by participants, so only the public fields: the override winner
  // and published flag must not leak before the organizer publishes (#189).
  async getCategories(): Promise<PublicVoteCategory[]> {
    return await this.prisma.voteCategory.findMany({
      select: { id: true, name: true, description: true },
      orderBy: [
        {
          id: 'asc',
        },
      ],
    });
  }

  async getCategoriesWithVotes(): Promise<VoteCategory[]> {
    return await this.prisma.voteCategory.findMany({
      include: {
        votes: true,
      },
    });
  }

  async getVotesByCategoryId(categoryId: number): Promise<Vote[]> {
    return await this.prisma.vote.findMany({
      where: { categoryId },
      include: {
        car: true,
        voter: true,
      },
    });
  }

  async createVote(createVoteDto: CreateVoteDto): Promise<Vote> {
    // Check if a vote already exists for this voter in this category
    const existingVote = await this.prisma.vote.findFirst({
      where: {
        voterId: createVoteDto.voterId,
        categoryId: createVoteDto.categoryId,
      },
    });

    if (existingVote) {
      // Update the existing vote
      return await this.prisma.vote.update({
        where: { id: existingVote.id },
        data: {
          carId: createVoteDto.carId,
          score: createVoteDto.score,
        },
      });
    }

    // Create a new vote if none exists
    return await this.prisma.vote.create({
      data: {
        carId: createVoteDto.carId,
        voterId: createVoteDto.voterId,
        score: createVoteDto.score,
        categoryId: createVoteDto.categoryId,
      },
    });
  }

  async findAll(): Promise<Vote[]> {
    return await this.prisma.vote.findMany({
      include: {
        car: true,
        voter: true,
      },
    });
  }

  async findOne(id: number): Promise<Vote | null> {
    return await this.prisma.vote.findUnique({
      where: { id },
      include: {
        car: true,
        voter: true,
      },
    });
  }

  async remove(id: number): Promise<Vote> {
    return await this.prisma.vote.delete({
      where: { id },
    });
  }

  async getVotesByCarId(carId: number): Promise<Vote[]> {
    return await this.prisma.vote.findMany({
      where: { carId },
      include: {
        voter: true,
      },
    });
  }

  async updateCategory(
    id: number,
    updateVoteCategoryDto: UpdateVoteCategoryDto,
  ): Promise<VoteCategory> {
    const category = await this.prisma.voteCategory.findUnique({
      where: { id },
    });

    if (!category) {
      throw new NotFoundException(`Vote category with ID ${id} not found`);
    }

    return await this.prisma.voteCategory.update({
      where: { id },
      data: updateVoteCategoryDto,
    });
  }

  async deleteCategory(id: number): Promise<VoteCategory> {
    const category = await this.prisma.voteCategory.findUnique({
      where: { id },
      include: {
        votes: true,
      },
    });

    if (!category) {
      throw new NotFoundException(`Vote category with ID ${id} not found`);
    }

    // First delete all votes in this category
    if (category.votes.length > 0) {
      await this.prisma.vote.deleteMany({
        where: { categoryId: id },
      });
    }

    // Then delete the category
    return await this.prisma.voteCategory.delete({
      where: { id },
    });
  }

  /*Groups votes by carId within a specific category
    Calculates the sum of scores for each car (assumes that each car can have multiple votes in a category)
    Includes car and racer details in the response
    Orders results by total score in descending order*/
  async getVotesByVoterId(voterId: number): Promise<Vote[]> {
    return await this.prisma.vote.findMany({
      where: { voterId },
      include: {
        //car: true,
        category: true,
      },
    });
  }
  async getSumScoresByCategory(categoryId: number) {
    const voteSums = await this.prisma.vote.groupBy({
      by: ['carId'],
      where: {
        categoryId: categoryId,
      },
      _sum: {
        score: true,
      },
      orderBy: {
        _sum: {
          score: 'desc',
        },
      },
    });

    const carsWithScores = await Promise.all(
      voteSums.map(async (voteSum) => {
        const car = await this.prisma.car.findUnique({
          where: { id: voteSum.carId },
        });

        return {
          carId: voteSum.carId,
          carNumber: car?.carNumber,
          carName: car?.name,
          totalScore: voteSum._sum.score,
        };
      }),
    );

    return carsWithScores;
  }

  /**
   * Organizer view: per category the totals, whether the top is tied, the
   * winner the votes picked, any override, and what is published.
   */
  async getResultsForOrganizer(): Promise<CategoryResult[]> {
    const categories = await this.prisma.voteCategory.findMany({
      orderBy: { id: 'asc' },
    });
    const results: CategoryResult[] = [];
    for (const category of categories) {
      const scores = await this.getSumScoresByCategory(category.id);
      const { tie, computedWinnerCarId } = pickWinner(scores);
      results.push({
        categoryId: category.id,
        name: category.name,
        description: category.description,
        scores,
        tie,
        computedWinnerCarId,
        overrideCarId: category.winnerCarId,
        overrideNote: category.winnerNote,
        // The override wins over the count. A tie with no override has no winner.
        winnerCarId: category.winnerCarId ?? computedWinnerCarId,
        published: category.published,
      });
    }
    return results;
  }

  /** Winners of published categories only: car and racer, no vote counts. */
  async getPublishedWinners(): Promise<PublishedWinner[]> {
    const published = await this.getResultsForOrganizer();
    const winners: PublishedWinner[] = [];
    for (const result of published) {
      if (!result.published || result.winnerCarId === null) continue;
      const car = await this.prisma.car.findUnique({
        where: { id: result.winnerCarId },
        include: { racer: true },
      });
      if (!car) continue;
      winners.push({
        categoryId: result.categoryId,
        categoryName: result.name,
        carId: car.id,
        carNumber: car.carNumber,
        carName: car.name,
        carPhotoUrl: await this.photos
          .photoUrls([car.id])
          .then((urls) => urls.get(car.id)?.photoUrl ?? null),
        racerName: car.racer.name,
      });
    }
    return winners;
  }

  async setWinnerOverride(
    categoryId: number,
    carId: number,
    note?: string,
  ): Promise<VoteCategory> {
    await this.requireCategory(categoryId);
    const car = await this.prisma.car.findUnique({ where: { id: carId } });
    if (!car) throw new BadRequestException(`Car with ID ${carId} not found`);
    return await this.prisma.voteCategory.update({
      where: { id: categoryId },
      data: { winnerCarId: carId, winnerNote: note?.trim() || null },
    });
  }

  async clearWinnerOverride(categoryId: number): Promise<VoteCategory> {
    await this.requireCategory(categoryId);
    return await this.prisma.voteCategory.update({
      where: { id: categoryId },
      data: { winnerCarId: null, winnerNote: null },
    });
  }

  /**
   * Publishing needs a decided winner, so a tie has to be resolved with an
   * override first. Unpublishing is always allowed.
   */
  async setPublished(
    categoryId: number,
    published: boolean,
  ): Promise<VoteCategory> {
    const category = await this.requireCategory(categoryId);
    if (published && category.winnerCarId === null) {
      const { tie, computedWinnerCarId } = pickWinner(
        await this.getSumScoresByCategory(categoryId),
      );
      if (tie) {
        throw new BadRequestException(
          'Votes are tied. Choose a winner before publishing.',
        );
      }
      if (computedWinnerCarId === null) {
        throw new BadRequestException(
          'There are no votes in this category yet.',
        );
      }
    }
    return await this.prisma.voteCategory.update({
      where: { id: categoryId },
      data: { published },
    });
  }

  private async requireCategory(id: number): Promise<VoteCategory> {
    const category = await this.prisma.voteCategory.findUnique({
      where: { id },
    });
    if (!category) {
      throw new NotFoundException(`Vote category with ID ${id} not found`);
    }
    return category;
  }
}

/** What participants may see of a category. */
export type PublicVoteCategory = Pick<
  VoteCategory,
  'id' | 'name' | 'description'
>;

export interface CategoryResult {
  categoryId: number;
  name: string;
  description: string | null;
  scores: {
    carId: number;
    carNumber?: number;
    carName?: string;
    totalScore: number | null;
  }[];
  tie: boolean;
  computedWinnerCarId: number | null;
  overrideCarId: number | null;
  overrideNote: string | null;
  winnerCarId: number | null;
  published: boolean;
}

export interface PublishedWinner {
  categoryId: number;
  categoryName: string;
  carId: number;
  carNumber: number;
  carName: string;
  carPhotoUrl: string | null;
  racerName: string;
}

/** Scores arrive sorted high to low. A tie is two or more cars sharing the top score. */
export function pickWinner(
  scores: { carId: number; totalScore: number | null }[],
): {
  tie: boolean;
  computedWinnerCarId: number | null;
} {
  if (scores.length === 0) return { tie: false, computedWinnerCarId: null };
  const top = scores[0].totalScore ?? 0;
  const tied = scores.filter((s) => (s.totalScore ?? 0) === top).length > 1;
  return { tie: tied, computedWinnerCarId: tied ? null : scores[0].carId };
}

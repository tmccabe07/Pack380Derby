import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RaceService } from '../race/race.service';
import { RaceStage } from '../common/types/race.types';
import { findBestOfTheRest } from '../results/best-of-the-rest.query';
import {
  BEST_OF_THE_REST_KEY,
  BestOfTheRestPicks,
  CUB_RANKS,
  parsePicks,
  unresolvedTieRanks,
  validPick,
  DIVISIONS,
  HiddenRound,
  PUBLISHABLE_STAGES,
  PublishableStage,
  STAGE_RACE_TYPES,
  hiddenRounds,
  publishedKey,
} from './publication.logic';

export interface RoundPublication {
  racerType: string;
  stage: PublishableStage;
  published: boolean;
}

const CONFIG_ID = 1;
const STAGE_NAME = {
  [RaceStage.SEMIFINAL]: 'semifinal',
  [RaceStage.FINAL]: 'final',
};

/**
 * Which semifinal and final results families can see (#97). Heat results are
 * always visible; this gates cumulative totals and places.
 */
@Injectable()
export class PublicationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly races: RaceService,
  ) {}

  /** Keys like "cub:30" for every published round. */
  async getPublished(): Promise<string[]> {
    const row = await this.prisma.competitionConfig.findUnique({
      where: { id: CONFIG_ID },
      select: { publishedResults: true },
    });
    return row?.publishedResults ?? [];
  }

  async getHiddenRounds(): Promise<HiddenRound[]> {
    return hiddenRounds(await this.getPublished());
  }

  async list(): Promise<RoundPublication[]> {
    const published = await this.getPublished();
    return DIVISIONS.flatMap((racerType) =>
      PUBLISHABLE_STAGES.map((stage) => ({
        racerType,
        stage,
        published: published.includes(publishedKey(racerType, stage)),
      })),
    );
  }

  async set(
    racerType: string,
    stage: number,
    published: boolean,
  ): Promise<RoundPublication[]> {
    const division = racerType.toLowerCase();
    if (!(DIVISIONS as readonly string[]).includes(division)) {
      throw new BadRequestException(
        `Unknown racer type "${racerType}". Use cub, sibling or adult.`,
      );
    }
    if (!(PUBLISHABLE_STAGES as readonly number[]).includes(stage)) {
      throw new BadRequestException(
        'Only the semifinal (20) and final (30) are published. Preliminary results are always visible.',
      );
    }
    const round = stage as PublishableStage;
    const key = publishedKey(division, round);
    const current = await this.getPublished();
    if (published) await this.requireSettled(division, round);

    const next = published
      ? [...new Set([...current, key])]
      : current.filter((k) => k !== key);
    await this.prisma.competitionConfig.update({
      where: { id: CONFIG_ID },
      data: { publishedResults: next },
    });
    return this.list();
  }

  async isBestOfTheRestPublished(): Promise<boolean> {
    return (await this.getPublished()).includes(BEST_OF_THE_REST_KEY);
  }

  /**
   * Best of the rest depends on every round the cub division ran, so it can't
   * be published while any of them is unsettled. Unpublishing is always allowed.
   */
  async setBestOfTheRest(published: boolean): Promise<boolean> {
    const current = await this.getPublished();
    if (published) {
      await this.requireSettled('cub', RaceStage.SEMIFINAL);
      await this.requireSettled('cub', RaceStage.FINAL);
      await this.requireTiesPicked();
    }
    const next = published
      ? [...new Set([...current, BEST_OF_THE_REST_KEY])]
      : current.filter((k) => k !== BEST_OF_THE_REST_KEY);
    await this.prisma.competitionConfig.update({
      where: { id: CONFIG_ID },
      data: { publishedResults: next },
    });
    return published;
  }

  async getBestOfTheRestPicks(): Promise<BestOfTheRestPicks> {
    const row = await this.prisma.competitionConfig.findUnique({
      where: { id: CONFIG_ID },
      select: { bestOfTheRestWinners: true },
    });
    return parsePicks(row?.bestOfTheRestWinners);
  }

  /**
   * Chooses (or with null, clears) the winner of a tied rank. The car must be
   * one of the cars currently tied for that rank.
   */
  async setBestOfTheRestWinner(
    rank: string,
    carId: number | null,
  ): Promise<BestOfTheRestPicks> {
    const name = rank.toLowerCase();
    if (!(CUB_RANKS as readonly string[]).includes(name)) {
      throw new BadRequestException(
        `Best of the Rest is awarded in the cub ranks: ${CUB_RANKS.join(', ')}.`,
      );
    }
    const picks = await this.getBestOfTheRestPicks();
    if (carId === null) {
      delete picks[name];
    } else {
      const tied = (await findBestOfTheRest(this.prisma, name)).map(
        (r) => r.carId,
      );
      if (validPick(tied, carId) === undefined) {
        throw new BadRequestException(
          `Car ${carId} isn't tied for ${name} Best of the Rest. Pick one of the tied cars.`,
        );
      }
      picks[name] = carId;
    }
    await this.prisma.competitionConfig.update({
      where: { id: CONFIG_ID },
      data: { bestOfTheRestWinners: picks },
    });
    return picks;
  }

  /** Every tied rank needs a chosen winner before Best of the Rest is announced. */
  private async requireTiesPicked(): Promise<void> {
    const picks = await this.getBestOfTheRestPicks();
    const carIdsByRank: Record<string, number[]> = {};
    for (const rank of CUB_RANKS) {
      carIdsByRank[rank] = (await findBestOfTheRest(this.prisma, rank)).map(
        (r) => r.carId,
      );
    }
    const unresolved = unresolvedTieRanks(carIdsByRank, picks);
    if (unresolved.length > 0) {
      throw new BadRequestException(
        `${unresolved.join(', ')} ${unresolved.length === 1 ? 'has a tie' : 'have ties'} for Best of the Rest. Choose the winner of each tie on the organizer results page before publishing.`,
      );
    }
  }

  /** A round can't be published while it still has unscored heats or ties to break. */
  private async requireSettled(
    racerType: string,
    stage: PublishableStage,
  ): Promise<void> {
    const name = STAGE_NAME[stage];
    const raceTypes = STAGE_RACE_TYPES[stage];
    const exists = await this.prisma.race.findFirst({
      where: { raceType: stage, racerType },
    });
    if (!exists) {
      throw new BadRequestException(
        `The ${racerType} ${name} hasn't been created yet, so there is nothing to publish.`,
      );
    }
    for (const raceType of raceTypes) {
      const unscored = await this.races.findUnscoredHeats(raceType, racerType);
      if (unscored.length > 0) {
        throw new BadRequestException(
          `The ${racerType} ${name} still has ${unscored.length} unscored heat${unscored.length === 1 ? '' : 's'}. Score them before publishing.`,
        );
      }
    }
    if (stage === RaceStage.FINAL) {
      const status = await this.races.getFinalStatus(racerType);
      if (status.nextStep === 'create-runoff') {
        throw new BadRequestException(
          `The ${racerType} final has ties that need a run-off. Create and score the run-off before publishing.`,
        );
      }
    }
  }
}

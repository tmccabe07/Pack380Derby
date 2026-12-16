import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RaceService } from '../race/race.service';
import { RaceStage } from '../common/types/race.types';
import {
  BEST_OF_THE_REST_KEY,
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

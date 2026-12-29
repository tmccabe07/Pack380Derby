import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { isMultiPack } from '../common/utils/packs';

/** Same single row as the competition settings. */
const CONFIG_ID = 1;

export interface CurrentHeatLane {
  lane: number;
  carId: number;
  carNumber: number;
  carName: string;
  racerName: string;
  // Only in a multi-pack event.
  pack?: string;
  // Place once the heat is scored, otherwise null.
  result: number | null;
}

/** The heat on the track now, with what a display needs to show it. */
export interface CurrentHeat {
  raceId: number;
  heatId: number;
  raceName: string;
  raceType: number;
  racerType: string;
  lanes: CurrentHeatLane[];
}

/**
 * The "current heat" pointer for displays to follow (#88). The scorer moves
 * it forward with "Save and next heat". It's kept in the CompetitionConfig
 * row so it survives a server restart mid-event.
 */
@Injectable()
export class CurrentHeatService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The current heat, or null if none has been set yet or its race has since
   * been deleted.
   */
  async get(): Promise<CurrentHeat | null> {
    const row = await this.prisma.competitionConfig.findUnique({
      where: { id: CONFIG_ID },
      select: { currentRaceId: true, currentHeatId: true },
    });
    if (row?.currentRaceId == null || row.currentHeatId == null) return null;
    return this.describe(row.currentRaceId, row.currentHeatId);
  }

  /** Points displays at a heat. Throws 404 if the heat doesn't exist. */
  async set(raceId: number, heatId: number): Promise<CurrentHeat> {
    const heat = await this.describe(raceId, heatId);
    if (!heat) {
      throw new NotFoundException(`Race ${raceId} has no heat ${heatId + 1}.`);
    }
    // The settings row is created at startup, so this only touches the
    // pointer columns and leaves the lane and multiplier settings alone.
    await this.prisma.competitionConfig.update({
      where: { id: CONFIG_ID },
      data: { currentRaceId: raceId, currentHeatId: heatId },
    });
    return heat;
  }

  private async describe(
    raceId: number,
    heatId: number,
  ): Promise<CurrentHeat | null> {
    const multiPack = await isMultiPack(this.prisma);
    const lanes = await this.prisma.heatLane.findMany({
      where: { raceId, heatId },
      include: {
        race: { select: { raceName: true } },
        car: {
          select: {
            carNumber: true,
            name: true,
            racer: { select: { name: true, pack: multiPack } },
          },
        },
      },
      orderBy: [{ lane: 'asc' }],
    });
    if (lanes.length === 0) return null;
    const first = lanes[0];
    return {
      raceId,
      heatId,
      raceName: first.race.raceName,
      raceType: first.raceType,
      racerType: first.racerType,
      lanes: lanes.map((l) => ({
        lane: l.lane,
        carId: l.carId,
        carNumber: l.car.carNumber,
        carName: l.car.name,
        racerName: l.car.racer.name,
        ...(l.car.racer.pack && { pack: l.car.racer.pack }),
        result: l.result,
      })),
    };
  }
}

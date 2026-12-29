import { BadRequestException, Injectable, OnModuleInit } from '@nestjs/common';
import { CompetitionConfig } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  EMPTY_LANES_MESSAGE,
  INVALID_LANE_NUMBER_MESSAGE,
  LANE_COUNT_MESSAGE,
  MAX_LANES,
  MULTIPLIER_MESSAGE,
  duplicateLanesMessage,
  lanesOutOfRangeMessage,
} from './competition.messages';
import { Den, denListProblem } from '../common/utils/dens';

export { MAX_LANES };

/** Competition settings are stored in a single CompetitionConfig row. */
const CONFIG_ID = 1;

export interface CompetitionSettings {
  numLanes: number;
  usableLanes: number[];
  semifinalMultiplier: number;
  finalMultiplier: number;
  dens: Den[];
  multiPack: boolean;
}

export interface CompetitionConfigView extends CompetitionSettings {
  usableLaneCount: number;
}

export const DEFAULT_SETTINGS: CompetitionSettings = {
  numLanes: 6,
  usableLanes: [1, 2, 3, 4, 5, 6],
  semifinalMultiplier: 2,
  finalMultiplier: 1,
  dens: [],
  multiPack: false,
};

/**
 * Track and race settings for the event.
 *
 * The database row is the source of truth so a restart mid-event doesn't reset
 * the lane setup. An in-memory copy is kept so the race services can keep
 * reading settings synchronously; it is only replaced after a successful write.
 */
@Injectable()
export class CompetitionService implements OnModuleInit {
  private settings: CompetitionSettings = cloneSettings(DEFAULT_SETTINGS);

  // Serializes updates so two concurrent requests can't each validate against
  // the same stale settings and overwrite one another.
  private pendingWrite: Promise<unknown> = Promise.resolve();

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    // Creates the row with defaults on first run; otherwise just reads it.
    const row = await this.prisma.competitionConfig.upsert({
      where: { id: CONFIG_ID },
      create: { id: CONFIG_ID, ...DEFAULT_SETTINGS },
      update: {},
    });
    this.settings = fromRow(row);
  }

  getConfig(): CompetitionConfigView {
    return {
      ...cloneSettings(this.settings),
      usableLaneCount: this.settings.usableLanes.length,
    };
  }

  /**
   * Applies a partial update, validates the result, persists it, then updates
   * the in-memory copy. Throws BadRequestException for invalid settings.
   */
  updateConfig(
    changes: Partial<CompetitionSettings>,
  ): Promise<CompetitionConfigView> {
    const write = this.pendingWrite.then(async () => {
      const next = resolveSettings(this.settings, changes);
      const row = await this.prisma.competitionConfig.upsert({
        where: { id: CONFIG_ID },
        create: { id: CONFIG_ID, ...next },
        update: next,
      });
      this.settings = fromRow(row);
      return this.getConfig();
    });
    // Keep the queue going even if this write fails.
    this.pendingWrite = write.catch(() => undefined);
    return write;
  }

  // Read accessors used by the race services.
  getNumLanes(): number {
    return this.settings.numLanes;
  }

  getUsableLanes(): number[] {
    return [...this.settings.usableLanes];
  }

  getUsableLaneCount(): number {
    return this.settings.usableLanes.length;
  }

  getSemifinalMultiplier(): number {
    return this.settings.semifinalMultiplier;
  }

  getFinalMultiplier(): number {
    return this.settings.finalMultiplier;
  }
}

function cloneSettings(s: CompetitionSettings): CompetitionSettings {
  return {
    ...s,
    usableLanes: [...s.usableLanes],
    dens: s.dens.map((d) => ({ ...d })),
  };
}

function fromRow(row: CompetitionConfig): CompetitionSettings {
  return {
    numLanes: row.numLanes,
    usableLanes: [...row.usableLanes],
    semifinalMultiplier: row.semifinalMultiplier,
    finalMultiplier: row.finalMultiplier,
    dens: row.dens as Den[],
    multiPack: row.multiPack,
  };
}

/**
 * Merges changes into the current settings and validates the result.
 * Exported for unit testing.
 */
export function resolveSettings(
  current: CompetitionSettings,
  changes: Partial<CompetitionSettings>,
): CompetitionSettings {
  const numLanes = changes.numLanes ?? current.numLanes;
  if (!Number.isInteger(numLanes) || numLanes < 1 || numLanes > MAX_LANES) {
    throw new BadRequestException(LANE_COUNT_MESSAGE);
  }

  let usableLanes: number[];
  if (changes.usableLanes != null) {
    validateUsableLanes(changes.usableLanes, numLanes);
    usableLanes = [...changes.usableLanes].sort((a, b) => a - b);
  } else {
    // Lane count changed without an explicit lane list: drop lanes that no
    // longer exist, falling back to all lanes if none remain.
    usableLanes = current.usableLanes.filter((lane) => lane <= numLanes);
    if (usableLanes.length === 0) {
      usableLanes = Array.from({ length: numLanes }, (_, i) => i + 1);
    }
  }

  const semifinalMultiplier =
    changes.semifinalMultiplier ?? current.semifinalMultiplier;
  const finalMultiplier = changes.finalMultiplier ?? current.finalMultiplier;
  validateMultiplier(semifinalMultiplier);
  validateMultiplier(finalMultiplier);

  // The list is replaced as a whole; an empty list turns den checks off.
  const dens = (changes.dens ?? current.dens)
    .map(({ number, rank }) => ({ number, rank }))
    .sort((a, b) => a.number - b.number);
  const problem = denListProblem(dens);
  if (problem) throw new BadRequestException(problem);

  return {
    numLanes,
    usableLanes,
    semifinalMultiplier,
    finalMultiplier,
    dens,
    multiPack: changes.multiPack ?? current.multiPack,
  };
}

function validateUsableLanes(usableLanes: number[], numLanes: number): void {
  if (usableLanes.length === 0) {
    throw new BadRequestException(EMPTY_LANES_MESSAGE);
  }
  if (usableLanes.some((lane) => !Number.isInteger(lane) || lane < 1)) {
    throw new BadRequestException(INVALID_LANE_NUMBER_MESSAGE);
  }
  const duplicates = [
    ...new Set(
      usableLanes.filter((lane, i) => usableLanes.indexOf(lane) !== i),
    ),
  ].sort((a, b) => a - b);
  if (duplicates.length > 0) {
    throw new BadRequestException(duplicateLanesMessage(duplicates));
  }
  const tooHigh = usableLanes
    .filter((lane) => lane > numLanes)
    .sort((a, b) => a - b);
  if (tooHigh.length > 0) {
    throw new BadRequestException(lanesOutOfRangeMessage(tooHigh, numLanes));
  }
}

// A multiplier is the number of full heats that advance: numLanes x multiplier
// cars move on (see RaceProgressionService.calculateAdvancingCount). A
// fraction would give a partial car count and break the advancing cutoff.
function validateMultiplier(multiplier: number): void {
  if (!Number.isInteger(multiplier) || multiplier < 1) {
    throw new BadRequestException(MULTIPLIER_MESSAGE);
  }
}

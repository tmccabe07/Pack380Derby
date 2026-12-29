import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Racer } from '@prisma/client';
import { CreateRacerDto } from './dto/create-racer.dto';
import { UpdateRacerDto } from './dto/update-racer.dto';
import { errorMessage, errorStack } from '../common/utils/error';
import { Den, resolveCubDen } from '../common/utils/dens';
import { normalizePack } from '../common/utils/packs';

// Same ranks the create-racer API accepts (CreateRacerDto).
const VALID_RANKS = [
  'lion',
  'tiger',
  'wolf',
  'bear',
  'webelos',
  'aol',
  'sibling',
  'adult',
];

/** The event settings that decide what a racer needs. */
interface EntryRules {
  dens: Den[];
  multiPack: boolean;
}

/**
 * Applies the rules for a cub, returning any fields to store differently. A
 * multi-pack event needs the pack and ignores dens (#103); otherwise the den
 * rules apply (#206). A problem is reported as a 400.
 */
function cubFields(
  rules: EntryRules,
  cub: { den?: string | null; rank?: string | null; pack?: string | null },
) {
  if (rules.multiPack) {
    if (!normalizePack(cub.pack)) {
      throw new BadRequestException('Pack is required for cubs.');
    }
    return {};
  }
  try {
    return resolveCubDen(rules.dens, cub.den, cub.rank);
  } catch (error) {
    throw new BadRequestException(errorMessage(error));
  }
}

/** The pack as stored, or nothing when the request doesn't mention it. */
function packField(data: { pack?: string | null }) {
  return data.pack === undefined ? {} : { pack: normalizePack(data.pack) };
}

// Spreadsheets often put N/A, or nothing, as the rank for siblings and adults.
// The app stores their rank as their racer type, so import them the same way
// (docs/decisions/0005-sibling-adult-rank.md). Cubs still need a scout rank,
// which can come from their den.
function normalizeImportRank(rank: string, racerType: string): string {
  const normalized = rank.toLowerCase();
  if (racerType !== 'cub' && (normalized === '' || normalized === 'n/a')) {
    return racerType;
  }
  return normalized;
}

@Injectable()
export class RacerService {
  private readonly logger = new Logger(RacerService.name);

  constructor(private prisma: PrismaService) {}

  private async entryRules(): Promise<EntryRules> {
    const config = await this.prisma.competitionConfig.findUnique({
      where: { id: 1 },
    });
    return {
      dens: (config?.dens ?? []) as Den[],
      multiPack: config?.multiPack ?? false,
    };
  }

  async createRacer(data: CreateRacerDto): Promise<Racer> {
    const racerType = data.racerType || 'cub'; // Default to 'cub' if not provided
    const cub =
      racerType === 'cub' ? cubFields(await this.entryRules(), data) : {};
    return await this.prisma.racer.create({
      data: { ...data, ...packField(data), ...cub, racerType },
    });
  }

  async update(id: number, updateData: UpdateRacerDto): Promise<Racer | null> {
    const checkIndex = await this.prisma.racer.findUnique({
      where: {
        id: id,
      },
    });

    if (checkIndex === null) {
      return null;
    }

    // The rules apply to the racer as it will be after the change.
    const after = { ...checkIndex, ...updateData };
    const cub =
      after.racerType === 'cub'
        ? cubFields(await this.entryRules(), after)
        : {};

    return await this.prisma.racer.update({
      where: {
        id: id,
      },
      data: { ...updateData, ...packField(updateData), ...cub },
    });
  }

  async searchByName(q: string): Promise<Racer[]> {
    return this.prisma.racer.findMany({
      where: {
        name: {
          contains: q,
          mode: 'insensitive',
        },
      },
    });
  }
  async findAll(): Promise<Racer[]> {
    return this.prisma.racer.findMany({
      orderBy: [
        {
          id: 'asc',
        },
      ],
    });
  }

  async findOne(id: number): Promise<Racer | null> {
    const oneValue = await this.prisma.racer.findUnique({
      where: {
        id: id,
      },
    });

    if (oneValue === null) {
      return null;
    }

    return oneValue;
  }

  async remove(id: number): Promise<Racer | null> {
    const checkIndex = await this.prisma.racer.findUnique({
      where: {
        id: id,
      },
    });

    if (checkIndex === null) {
      return null;
    }

    return await this.prisma.racer.delete({
      where: {
        id: id,
      },
    });
  }

  async clearRacerTable(): Promise<string> {
    await this.prisma.$queryRaw`DELETE FROM public."Racer"`;
    await this.prisma
      .$queryRaw`ALTER SEQUENCE public."Racer_id_seq" RESTART WITH 1`;
    return 'Racer table dropped and sequence restarted';
  }

  async importRacersFromCSV(
    fileBuffer: Buffer,
  ): Promise<{ success: number; failed: number; errors: string[] }> {
    const results = {
      success: 0,
      failed: 0,
      errors: [] as string[],
    };

    try {
      // Convert buffer to string and normalize line endings
      const content = fileBuffer.toString('utf-8').replace(/\r\n/g, '\n');
      this.logger.debug(`Raw content: ${content}`);

      // Split into lines and remove empty lines
      const lines = content
        .split('\n')
        .filter((line) => line.trim().length > 0);
      this.logger.debug(`Lines after split: ${JSON.stringify(lines)}`);

      if (lines.length === 0) {
        throw new BadRequestException('CSV file is empty');
      }

      // Validate header
      const header = lines[0].toLowerCase().trim();
      this.logger.debug(`Header: ${header}`);
      // The pack column is optional, so older files still import (#103).
      const columns = 'name,den,rank,racertype';
      if (header !== columns && header !== `${columns},pack`) {
        throw new BadRequestException(
          `Invalid CSV header. Expected: '${columns}' or '${columns},pack', Got: '${header}'`,
        );
      }
      const columnCount = header.split(',').length;

      const rules = await this.entryRules();

      // Process each line
      for (const line of lines.slice(1)) {
        try {
          this.logger.debug(`Processing line: ${line}`);

          const fields = line.split(',').map((field) => field.trim());
          this.logger.debug(`Split fields: ${JSON.stringify(fields)}`);

          if (fields.length !== columnCount) {
            throw new Error(
              `Expected ${columnCount} fields (${header}), but got ${fields.length} fields`,
            );
          }

          const [name, den, rank, racerType, pack] = fields;
          if (!name) {
            throw new Error('Name is required');
          }

          const validRacerTypes = ['cub', 'sibling', 'adult'];
          const normalizedRacerType = racerType.toLowerCase();
          if (!validRacerTypes.includes(normalizedRacerType)) {
            throw new Error(
              `Invalid racerType: ${racerType}. Must be one of: ${validRacerTypes.join(', ')}`,
            );
          }

          let normalizedRank = normalizeImportRank(rank, normalizedRacerType);
          // A cub's blank rank comes from the den, except in a multi-pack
          // event where dens aren't used. createRacer checks the rest.
          if (
            normalizedRacerType === 'cub' &&
            !normalizedRank &&
            !rules.multiPack
          ) {
            normalizedRank = resolveCubDen(rules.dens, den, '').rank;
          }
          if (!VALID_RANKS.includes(normalizedRank)) {
            throw new Error(
              `Invalid rank: ${rank}. Must be one of: ${VALID_RANKS.join(', ')}. Siblings and adults can also use N/A or leave it blank.`,
            );
          }
          // Create racer
          await this.createRacer({
            name,
            den: den,
            rank: normalizedRank,
            racerType: normalizedRacerType,
            pack,
          });

          this.logger.log(`Successfully created racer: ${name}`);
          results.success++;
        } catch (error) {
          this.logger.error(
            `Error processing line: ${line}`,
            errorStack(error),
          );
          results.failed++;
          results.errors.push(
            `Failed to import racer from line: ${line}. Error: ${errorMessage(error)}`,
          );
        }
      }
    } catch (error) {
      this.logger.error('Fatal error during import:', errorStack(error));
      throw new BadRequestException(
        `CSV import failed: ${errorMessage(error)}`,
      );
    }

    this.logger.log(`Import completed: ${JSON.stringify(results)}`);
    return results;
  }
}

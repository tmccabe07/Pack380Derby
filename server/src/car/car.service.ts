import {
  Injectable,
  BadRequestException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { CreateCarDto } from './dto/create-car.dto';
import { UpdateCarDto } from './dto/update-car.dto';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';
import { CarRecord } from './car-record';
import { errorMessage, errorStack } from '../common/utils/error';
import {
  CAR_WEIGHT_RULE,
  isValidCarWeight,
  parseWeightText,
} from './car-weight';

/** True when an insert or update broke the unique index on carNumber. */
function isCarNumberConflict(err: unknown): boolean {
  if (
    !(err instanceof Prisma.PrismaClientKnownRequestError) ||
    err.code !== 'P2002'
  ) {
    return false;
  }
  const target = err.meta?.target;
  return Array.isArray(target)
    ? target.includes('carNumber')
    : String(target).includes('carNumber');
}

@Injectable()
export class CarService {
  private readonly logger = new Logger(CarService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Creates a car. Without a carNumber it gets the lowest number nobody holds,
   * so deleting a car and registering again reuses the freed number (#93).
   */
  async create(data: CreateCarDto): Promise<CarRecord> {
    const { carNumber: requested, ...rest } = data;
    if (requested !== undefined) {
      try {
        return await this.prisma.car.create({
          data: { ...rest, carNumber: requested },
        });
      } catch (err) {
        throw await this.duplicateNumberError(err, requested);
      }
    }
    // Two check-ins at once can pick the same number; the unique index stops
    // the second insert, so pick again.
    for (let attempt = 0; attempt < 5; attempt++) {
      const carNumber = await this.lowestFreeCarNumber();
      try {
        return await this.prisma.car.create({ data: { ...rest, carNumber } });
      } catch (err) {
        if (!isCarNumberConflict(err)) throw err;
      }
    }
    throw new ConflictException(
      'Could not assign a car number; please try again.',
    );
  }

  private async lowestFreeCarNumber(): Promise<number> {
    const taken = await this.prisma.car.findMany({
      select: { carNumber: true },
      orderBy: { carNumber: 'asc' },
    });
    let next = 1;
    for (const { carNumber } of taken) {
      if (carNumber > next) break;
      if (carNumber === next) next++;
    }
    return next;
  }

  /**
   * Turns a unique-index violation on carNumber into a 409 that also names the
   * lowest free number, so an organizer doesn't have to guess one (#93).
   */
  private async duplicateNumberError(
    err: unknown,
    carNumber: number,
  ): Promise<unknown> {
    if (!isCarNumberConflict(err)) return err;
    const free = await this.lowestFreeCarNumber();
    return new ConflictException(
      `Car number ${carNumber} is already in use. The lowest free number is ${free}.`,
    );
  }

  async findAll(includeRacer: boolean = false): Promise<CarRecord[]> {
    return await this.prisma.car.findMany({
      ...(includeRacer && {
        include: {
          racer: true,
        },
      }),
      orderBy: [
        {
          carNumber: 'asc',
        },
      ],
    });
  }

  async findAllByRank(inputRank: string): Promise<CarRecord[]> {
    return await this.prisma.car.findMany({
      where: {
        racer: {
          rank: inputRank,
        },
      },
      include: {
        racer: true,
      },
      orderBy: [
        {
          carNumber: 'asc',
        },
      ],
    });
  }

  async findAllByRacerType(racerType: string): Promise<CarRecord[]> {
    return await this.prisma.car.findMany({
      where: {
        racer: {
          racerType: racerType.toLowerCase(),
        },
      },
      include: {
        racer: true,
      },
      orderBy: [
        {
          carNumber: 'asc',
        },
      ],
    });
  }

  async findOne(id: number): Promise<CarRecord | null> {
    const oneValue = await this.prisma.car.findUnique({
      where: {
        id: id,
      },
      include: {
        racer: true,
      },
    });

    if (oneValue === null) {
      return null;
    }

    return oneValue;
  }

  async update(
    id: number,
    updateCarDto: UpdateCarDto,
  ): Promise<CarRecord | null> {
    const checkIndex = await this.prisma.car.findUnique({
      where: {
        id: id,
      },
    });

    if (checkIndex === null) {
      return null;
    }

    try {
      return await this.prisma.car.update({
        where: {
          id: id,
        },
        data: updateCarDto,
      });
    } catch (err) {
      throw await this.duplicateNumberError(err, updateCarDto.carNumber ?? -1);
    }
  }

  async remove(id: number): Promise<CarRecord | null> {
    const checkIndex = await this.prisma.car.findUnique({
      where: {
        id: id,
      },
    });

    if (checkIndex === null) {
      return null;
    }

    return await this.prisma.car.delete({
      where: {
        id: id,
      },
    });
  }

  async clearCarTable(): Promise<string> {
    await this.prisma.$queryRaw`DELETE FROM public."Car"`;
    await this.prisma
      .$queryRaw`ALTER SEQUENCE public."Car_id_seq" RESTART WITH 1`;
    return 'Car table dropped and sequence restarted';
  }

  async importCarsFromCSV(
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
      if (header !== 'name,weight,racerid,year,image') {
        throw new BadRequestException(
          `Invalid CSV header. Expected: 'name,weight,racerid,year,image', Got: '${header}'`,
        );
      }

      // Process each line
      for (const line of lines.slice(1)) {
        try {
          this.logger.debug(`Processing line: ${line}`);
          const fields = line.split(',').map((field) => field.trim());
          this.logger.debug(`Split fields: ${JSON.stringify(fields)}`);
          if (fields.length !== 5) {
            throw new Error(
              `Expected 5 fields, but got ${fields.length} fields`,
            );
          }

          const [name, weightStr, racerIdStr, yearStr, image] = fields;

          // Validate required name
          if (!name) {
            throw new Error('Name is required');
          }

          // Convert and validate numeric fields
          const weight = parseWeightText(weightStr);
          if (weight === undefined || !isValidCarWeight(weight)) {
            throw new Error(
              `Invalid weight: "${weightStr}" (${CAR_WEIGHT_RULE})`,
            );
          }

          const racerId = racerIdStr ? parseInt(racerIdStr) : null;
          if (racerId !== null && isNaN(racerId)) {
            throw new Error(`Invalid racerId: ${racerIdStr}`);
          }

          const year = yearStr ? parseInt(yearStr) : null;
          if (year !== null && isNaN(year)) {
            throw new Error(`Invalid year: ${yearStr}`);
          }

          // Validate that racerId is provided and that referenced racer exists
          if (racerId === null) {
            throw new Error('RacerId is required');
          }

          const racer = await this.prisma.racer.findUnique({
            where: { id: racerId },
          });
          if (!racer) {
            throw new Error(`Racer with ID ${racerId} not found`);
          }

          // Create car
          const carDto: CreateCarDto = {
            name,
            weight,
            racerId: racerId,
            year: year || undefined,
            image,
          };
          await this.create(carDto);

          this.logger.log(`Successfully created car: ${name}`);
          results.success++;
        } catch (error) {
          this.logger.error(
            `Error processing line: ${line}`,
            errorStack(error),
          );
          results.failed++;
          results.errors.push(
            `Failed to import car from line: ${line}. Error: ${errorMessage(error)}`,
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

  async findAllByRacerId(racerId: string): Promise<CarRecord[]> {
    return await this.prisma.car.findMany({
      where: {
        racerId: Number(racerId),
      },
      orderBy: [{ id: 'asc' }],
    });
  }

  async findRacesByCarId(carId: number) {
    return await this.prisma.heatLane.findMany({
      where: {
        carId: carId,
      },
      select: {
        raceId: true,
        heatId: true,
        lane: true,
        result: true,
        race: {
          select: {
            raceName: true,
          },
        },
      },
      orderBy: [{ raceId: 'asc' }, { heatId: 'asc' }, { lane: 'asc' }],
    });
  }
}

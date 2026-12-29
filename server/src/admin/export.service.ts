import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { toCsv } from './csv';

// Stage names as the app shows them (raceType values).
const STAGE_NAMES: Record<number, string> = {
  1: 'Initialize',
  10: 'Preliminary',
  20: 'Semifinal',
  30: 'Final',
  40: 'Preliminary Deadheat',
  50: 'Semifinal Deadheat',
  60: 'Final Run-off',
};

/** CSV exports of racers, cars and heat results, for spreadsheets. */
@Injectable()
export class ExportService {
  constructor(private readonly prisma: PrismaService) {}

  async racersCsv(): Promise<string> {
    const racers = await this.prisma.racer.findMany({ orderBy: { id: 'asc' } });
    return toCsv(
      ['id', 'name', 'division', 'rank', 'den', 'pack'],
      racers.map((r) => [r.id, r.name, r.racerType, r.rank, r.den, r.pack]),
    );
  }

  /** Photos are left out: they're large base64 text, useless in a spreadsheet. */
  async carsCsv(): Promise<string> {
    const cars = await this.prisma.car.findMany({
      orderBy: { id: 'asc' },
      include: { racer: true },
    });
    return toCsv(
      [
        'id',
        'car_number',
        'name',
        'weight',
        'year',
        'racer_id',
        'racer_name',
        'division',
        'rank',
        'den',
        'pack',
      ],
      cars.map((c) => [
        c.id,
        c.carNumber,
        c.name,
        c.weight,
        c.year,
        c.racerId,
        c.racer.name,
        c.racer.racerType,
        c.racer.rank,
        c.racer.den,
        c.racer.pack,
      ]),
    );
  }

  /** One row per lane: where each car ran and the place it got. */
  async resultsCsv(): Promise<string> {
    const lanes = await this.prisma.heatLane.findMany({
      orderBy: [{ raceId: 'asc' }, { heatId: 'asc' }, { lane: 'asc' }],
      include: { race: true, car: { include: { racer: true } } },
    });
    return toCsv(
      [
        'race_id',
        'race_name',
        'stage',
        'division',
        'heat',
        'lane',
        'car_id',
        'car_number',
        'car_name',
        'racer_name',
        'rank',
        'place',
        'pack',
      ],
      lanes.map((l) => [
        l.raceId,
        l.race.raceName,
        STAGE_NAMES[l.raceType] ?? l.raceType,
        l.racerType,
        // Heats are numbered from 1 in the app; heatId starts at 0.
        l.heatId + 1,
        l.lane,
        l.carId,
        l.car.carNumber,
        l.car.name,
        l.car.racer.name,
        l.car.racer.rank,
        l.result,
        l.car.racer.pack,
      ]),
    );
  }
}

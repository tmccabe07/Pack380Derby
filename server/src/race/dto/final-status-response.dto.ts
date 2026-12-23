import { ApiProperty } from '@nestjs/swagger';

/**
 * What an organizer needs to do next to settle a division's final (#87):
 * - `no-final`: no final yet
 * - `score-final`: the final has unscored heats
 * - `score-runoff`: a run-off has unscored heats
 * - `create-runoff`: the final is scored and has ties; create a run-off
 * - `done`: every finalist has a place
 */
export type FinalNextStep =
  | 'no-final'
  | 'score-final'
  | 'score-runoff'
  | 'create-runoff'
  | 'done';

export class FinalTieCarDto {
  @ApiProperty({ example: 21 })
  carId: number;

  @ApiProperty({ example: 'Blue Lightning' })
  @ApiProperty({ example: 7 })
  carNumber: number;

  @ApiProperty({ example: 'Blue Lightning' })
  carName: string;

  @ApiProperty({ example: 'Sam', nullable: true })
  racerName: string | null;
}

export class FinalTieDto {
  @ApiProperty({ example: 1, description: 'First place the tied cars share' })
  fromPlace: number;

  @ApiProperty({ example: 2, description: 'Last place the run-off decides' })
  toPlace: number;

  @ApiProperty({ type: [FinalTieCarDto] })
  cars: FinalTieCarDto[];
}

export class RunoffHeatPlacesDto {
  @ApiProperty({ example: 9 })
  raceId: number;

  @ApiProperty({ example: 0, description: 'Heat ID, 0-based' })
  heatId: number;

  @ApiProperty({ example: 1 })
  fromPlace: number;

  @ApiProperty({ example: 2 })
  toPlace: number;
}

export class FinalStatusResponseDto {
  @ApiProperty({
    enum: ['no-final', 'score-final', 'score-runoff', 'create-runoff', 'done'],
  })
  nextStep: FinalNextStep;

  @ApiProperty({
    type: [FinalTieDto],
    description:
      'Ties in the final that no run-off has broken. Empty until the final is fully scored.',
  })
  ties: FinalTieDto[];

  @ApiProperty({
    type: [RunoffHeatPlacesDto],
    description: 'The places each run-off heat decides',
  })
  runoffHeats: RunoffHeatPlacesDto[];
}

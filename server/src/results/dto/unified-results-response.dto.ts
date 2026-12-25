import { ApiProperty } from '@nestjs/swagger';
import { CarDetailsDto } from './car-details.dto';

export class UnifiedResultsResponseDto extends CarDetailsDto {
  @ApiProperty({
    example: 1,
    description: 'The ID of the car',
  })
  carId: number;

  @ApiProperty({
    example: 'lion',
    description:
      'The rank of the racer (e.g., lion, tiger, wolf, bear, webelos, aol, cub, sibling, adult)',
    required: false,
    nullable: true,
  })
  rank?: string | null;

  @ApiProperty({
    example: 'cub',
    description: 'The racer type (cub, sibling, adult)',
    required: false,
    nullable: true,
  })
  racerType?: string | null;

  @ApiProperty({
    example: 10,
    description:
      'Race type code (10=preliminary, 20=semi, 30=final, 40=preliminarydeadheat, 50=semideadheat, 60=final run-off). Null when aggregating across all race types.',
    required: false,
    nullable: true,
  })
  raceType?: number | null;

  @ApiProperty({
    example: 306,
    description:
      'The weighted total place of all heats for this car (result * 100 for each heat, summed)',
  })
  weightedTotal: number;

  @ApiProperty({
    example: 3,
    description:
      'Place in the final, using run-offs to break ties. Cars still tied share a place. Only set when filtering by raceType 30.',
    required: false,
  })
  place?: number;

  @ApiProperty({
    example: 2,
    description:
      'Heats this car has a place in. This and the three fields below are only set when filtering by raceType.',
    required: false,
  })
  heatsRun?: number;

  @ApiProperty({
    example: 4,
    description:
      'Heats this car is drawn in. A car with fewer heatsRun is incomplete: it is listed last and gets no place.',
    required: false,
  })
  heatsScheduled?: number;

  @ApiProperty({
    example: 3,
    description: 'Heats in this stage with every place entered',
    required: false,
  })
  stageHeatsRun?: number;

  @ApiProperty({
    example: 6,
    description: 'Heats in this stage',
    required: false,
  })
  stageHeatsTotal?: number;
}

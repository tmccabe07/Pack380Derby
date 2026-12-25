import { ApiProperty } from '@nestjs/swagger';
import { CarDetailsDto } from './car-details.dto';

export class RankResultsResponseDto extends CarDetailsDto {
  @ApiProperty({
    example: 1,
    description: 'The ID of the car',
  })
  carId: number;

  @ApiProperty({
    example: 'lion',
    description: 'The rank of the car',
    enum: [
      'lion',
      'tiger',
      'wolf',
      'bear',
      'webelos',
      'aol',
      'sibling',
      'adult',
    ],
  })
  rank: string;

  @ApiProperty({
    example: 10,
    description:
      'Race type code (10=preliminary, 20=semi, 30=final, 40=preliminarydeadheat, 50=semideadheat, 60=final run-off). Null when aggregating across all race types.',
    required: false,
    nullable: true,
  })
  raceType?: number | null;

  @ApiProperty({
    example: 106,
    description: 'The summed place of all heats for this car, plus 100',
  })
  totalPlace: number;

  @ApiProperty({
    description:
      'True when more than one car is tied for the award in this rank',
    required: false,
  })
  tied?: boolean;

  @ApiProperty({
    description:
      'Organizers only: whether this tied car is the one chosen as the winner. Absent until a car is chosen.',
    required: false,
  })
  winner?: boolean;
}

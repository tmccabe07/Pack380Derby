import {
  IsString,
  IsNotEmpty,
  IsInt,
  IsIn,
  IsOptional,
  Min,
  Max,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateRaceDto {
  @ApiProperty({
    example: 10,
    description:
      'The type of the race, valid values are 10 to generate prelim, 20 to generate semifinals, 30 to generate final',
    required: true,
  })
  @IsInt()
  @IsIn([10, 20, 30], { message: 'raceType must be one of: 10, 20, 30' })
  @IsNotEmpty()
  raceType: number;

  @ApiProperty({
    example: 'cub',
    description: 'The type of the racer, valid values are cub, sibling, adult',
    required: true,
  })
  @IsString()
  @IsIn(['cub', 'sibling', 'adult'], {
    message: 'racerType must be one of: cub, sibling, adult',
  })
  @IsNotEmpty()
  racerType: string;

  @ApiProperty({
    example: 'rotation',
    description:
      'Preliminary only. rotation builds every round at once so each car runs a different lane in every round (while rounds <= lanes); random (the default) creates one independently shuffled race.',
    required: false,
    enum: ['random', 'rotation'],
  })
  @IsOptional()
  @IsIn(['random', 'rotation'], {
    message: 'laneMode must be one of: random, rotation',
  })
  laneMode?: 'random' | 'rotation';

  @ApiProperty({
    example: 3,
    description:
      'Preliminary rotation only: how many rounds to create, 1 to 12. Defaults to 3.',
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  rounds?: number;
}

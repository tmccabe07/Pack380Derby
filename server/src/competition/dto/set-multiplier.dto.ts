import { IsInt, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { MULTIPLIER_MESSAGE } from '../competition.messages';

export class SetMultiplierDto {
  @ApiProperty({ 
    description: 'Number of full heats (numLanes x multiplier cars) that advance',
    minimum: 1,
    example: 2
  })
  @IsInt({ message: MULTIPLIER_MESSAGE })
  @Min(1, { message: MULTIPLIER_MESSAGE })
  multiplier: number;
}

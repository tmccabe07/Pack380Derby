import { IsInt, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class SetMultiplierDto {
  @ApiProperty({ 
    description: 'Number of full heats (numLanes x multiplier cars) that advance',
    minimum: 1,
    example: 2
  })
  @IsInt()
  @Min(1)
  multiplier: number;
}

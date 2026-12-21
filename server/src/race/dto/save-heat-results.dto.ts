import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayNotEmpty, IsArray, IsInt, ValidateNested } from 'class-validator';

export class HeatLaneResultDto {
  @ApiProperty({ example: 17, description: 'ID of the heat lane' })
  @IsInt()
  laneId: number;

  @ApiProperty({
    example: 1,
    description: 'Finishing place, from 1 to the number of cars in the heat',
  })
  @IsInt()
  result: number;
}

/** Places for every car in one heat, saved together (#88). */
export class SaveHeatResultsDto {
  @ApiProperty({ type: [HeatLaneResultDto] })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => HeatLaneResultDto)
  results: HeatLaneResultDto[];
}

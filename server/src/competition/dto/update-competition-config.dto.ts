import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  Max,
  Min,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { MAX_LANES } from '../competition.service';

/** Partial update for PUT /competition/config; omitted fields are unchanged. */
export class UpdateCompetitionConfigDto {
  @ApiPropertyOptional({
    description: `Total number of lanes on the track (1-${MAX_LANES})`,
    minimum: 1,
    maximum: MAX_LANES,
    example: 4,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_LANES)
  numLanes?: number;

  @ApiPropertyOptional({
    description:
      'Usable lane numbers (1-based), each between 1 and numLanes. If omitted while numLanes shrinks, lanes above numLanes are dropped.',
    example: [1, 2, 3, 4],
    isArray: true,
    type: Number,
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_LANES)
  @IsInt({ each: true })
  usableLanes?: number[];

  @ApiPropertyOptional({
    description:
      'Number of full heats (numLanes x multiplier cars) that advance to the semifinal',
    minimum: 1,
    example: 2,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  semifinalMultiplier?: number;

  @ApiPropertyOptional({
    description:
      'Number of full heats (numLanes x multiplier cars) that advance to the final',
    minimum: 1,
    example: 1,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  finalMultiplier?: number;
}

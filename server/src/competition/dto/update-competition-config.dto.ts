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
import {
  EMPTY_LANES_MESSAGE,
  INVALID_LANE_NUMBER_MESSAGE,
  LANE_COUNT_MESSAGE,
  LANE_LIST_FORMAT_MESSAGE,
  MAX_LANES,
  MULTIPLIER_MESSAGE,
} from '../competition.messages';

// Custom messages: the app shows these to volunteers as-is.
const laneCount = { message: LANE_COUNT_MESSAGE };
const multiplier = { message: MULTIPLIER_MESSAGE };

/** Partial update for PUT /competition/config; omitted fields are unchanged. */
export class UpdateCompetitionConfigDto {
  @ApiPropertyOptional({
    description: `Total number of lanes on the track (1-${MAX_LANES})`,
    minimum: 1,
    maximum: MAX_LANES,
    example: 4,
  })
  @IsOptional()
  @IsInt(laneCount)
  @Min(1, laneCount)
  @Max(MAX_LANES, laneCount)
  numLanes?: number;

  @ApiPropertyOptional({
    description:
      'Usable lane numbers (1-based), each between 1 and numLanes. If omitted while numLanes shrinks, lanes above numLanes are dropped.',
    example: [1, 2, 3, 4],
    isArray: true,
    type: Number,
  })
  @IsOptional()
  @IsArray({ message: LANE_LIST_FORMAT_MESSAGE })
  @ArrayMinSize(1, { message: EMPTY_LANES_MESSAGE })
  @ArrayMaxSize(MAX_LANES, {
    message: `List at most ${MAX_LANES} usable lanes.`,
  })
  @IsInt({ each: true, message: INVALID_LANE_NUMBER_MESSAGE })
  usableLanes?: number[];

  @ApiPropertyOptional({
    description:
      'Number of full heats (numLanes x multiplier cars) that advance to the semifinal',
    minimum: 1,
    example: 2,
  })
  @IsOptional()
  @IsInt(multiplier)
  @Min(1, multiplier)
  semifinalMultiplier?: number;

  @ApiPropertyOptional({
    description:
      'Number of full heats (numLanes x multiplier cars) that advance to the final',
    minimum: 1,
    example: 1,
  })
  @IsOptional()
  @IsInt(multiplier)
  @Min(1, multiplier)
  finalMultiplier?: number;
}

import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Min } from 'class-validator';

/** Body for PUT /competition/current-heat (#88). */
export class SetCurrentHeatDto {
  @ApiProperty({ example: 4, description: 'ID of the race' })
  @IsInt()
  @Min(1)
  raceId: number;

  @ApiProperty({
    example: 0,
    description: 'Heat ID within the race (0-based; the app shows heat 1)',
  })
  @IsInt()
  @Min(0)
  heatId: number;
}

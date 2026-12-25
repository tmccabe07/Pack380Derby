import { ApiProperty } from '@nestjs/swagger';

export class TeamStandingDto {
  @ApiProperty({ example: '5' })
  key: string;

  @ApiProperty({ example: 'Den 5' })
  name: string;

  @ApiProperty({ example: 1, description: 'Tied teams share a place' })
  place: number;

  @ApiProperty({
    example: 14.2,
    description: 'Average pack position of the racers, lower is better',
  })
  score: number;

  @ApiProperty({ example: 4, description: 'Racers who have raced' })
  racers: number;

  @ApiProperty({ example: 6, description: 'Cubs with a registered car' })
  registered: number;

  @ApiProperty({ example: 'Wolf', description: 'Ranks on the team' })
  rank: string;
}

export class TeamStandingsResponseDto {
  @ApiProperty({ type: [TeamStandingDto] })
  dens: TeamStandingDto[];

  @ApiProperty({ type: [TeamStandingDto] })
  ranks: TeamStandingDto[];

  @ApiProperty({ description: 'The published cub semifinal is counted' })
  semifinalIncluded: boolean;

  @ApiProperty({ description: 'The published cub final is counted' })
  finalIncluded: boolean;
}

import { ApiProperty } from '@nestjs/swagger';

/** The car and racer of a result, so a table needs only one request (#89). */
export class CarDetailsDto {
  @ApiProperty({ example: 12, required: false })
  carNumber?: number;

  @ApiProperty({ example: 'Blue Streak', required: false })
  carName?: string;

  @ApiProperty({ example: 4, required: false })
  racerId?: number;

  @ApiProperty({ example: 'Timmy Johnson', required: false })
  racerName?: string;

  @ApiProperty({ example: 'Den 5', required: false, nullable: true })
  den?: string | null;

  @ApiProperty({
    example: '380',
    required: false,
    nullable: true,
    description: 'Only in a multi-pack event, which leaves out the den.',
  })
  pack?: string | null;

  @ApiProperty({ example: 'wolf', required: false, nullable: true })
  racerRank?: string | null;
}

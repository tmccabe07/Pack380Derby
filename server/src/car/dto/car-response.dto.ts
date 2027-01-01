import { ApiProperty } from '@nestjs/swagger';
import type { CarRecord } from '../car-record';

export class CarResponseDto implements CarRecord {
  @ApiProperty()
  id: number;

  @ApiProperty()
  carNumber: number;

  @ApiProperty()
  name: string;

  @ApiProperty()
  weight: number;

  @ApiProperty()
  racerId: number;

  @ApiProperty()
  year: number;

  @ApiProperty({
    nullable: true,
    description:
      'Signed link to the photo, relative to the API address. Null without a photo.',
  })
  photoUrl: string | null;

  @ApiProperty({
    nullable: true,
    description: 'Signed link to the smaller copy, for lists.',
  })
  thumbUrl: string | null;
}

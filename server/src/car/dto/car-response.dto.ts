import { ApiProperty } from '@nestjs/swagger';
import { Car as CarModel } from '@prisma/client';

export class CarResponseDto implements Omit<CarModel, 'image'> {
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
}

import {
  IsString,
  IsNotEmpty,
  IsInt,
  IsOptional,
  Min,
  ValidateBy,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import {
  CAR_WEIGHT_RULE,
  isValidCarWeight,
  MAX_CAR_WEIGHT,
} from '../car-weight';

export class CreateCarDto {
  @ApiProperty({
    example: 7,
    description:
      'The number written on the car, unique across all divisions. Leave out to get the lowest free number. Only organizers can call this route.',
    required: false,
  })
  @IsInt()
  @Min(1)
  @IsOptional()
  carNumber?: number;

  @ApiProperty({
    example: 'Lightning McQueen',
    description: 'The name of the car',
    required: true,
  })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({
    example: 4.98,
    description: 'The official weight of the car in ounces',
    required: true,
    minimum: 0,
    exclusiveMinimum: true,
    maximum: MAX_CAR_WEIGHT,
  })
  @ValidateBy({
    name: 'isCarWeight',
    validator: {
      validate: (value) => typeof value === 'number' && isValidCarWeight(value),
      defaultMessage: () => CAR_WEIGHT_RULE,
    },
  })
  weight: number;

  @ApiProperty({
    example: 1,
    description: 'The ID of the racer who owns this car',
    required: true,
  })
  @IsInt()
  racerId: number;

  @ApiProperty({
    example: '2025',
    description: 'The 4 digit year that this car raced',
    required: false,
    nullable: true,
  })
  @IsInt()
  @IsOptional()
  year?: number;

  @ApiProperty({
    example: '...',
    description:
      'The photo as a base64 data URI. When updating, leave out to keep the photo or send "" to remove it. Responses have photoUrl instead.',
    required: false,
    nullable: true,
  })
  @IsString()
  @IsOptional()
  image: string;

  @ApiProperty({
    description:
      'A smaller copy of image, shown in lists. Only used when sent with image.',
    required: false,
  })
  @IsString()
  @IsOptional()
  thumbnail?: string;
}

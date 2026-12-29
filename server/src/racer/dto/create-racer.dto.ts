import {
  IsString,
  IsNotEmpty,
  IsIn,
  IsOptional,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateRacerDto {
  @ApiProperty({
    example: 'Jane Doe',
    description: 'The name of the racer',
  })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({
    example: 'Den 8',
    description:
      'The den number, valid values are 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11',
  })
  den: string;

  @ApiProperty({
    example: 'Lion',
    description:
      'The rank, valid values are lion, tiger, wolf, bear, webelos, aol, sibling, adult',
  })
  @IsString()
  @IsNotEmpty()
  @IsIn(
    ['lion', 'tiger', 'wolf', 'bear', 'webelos', 'aol', 'sibling', 'adult'],
    {
      message:
        'rank must be one of: lion, tiger, wolf, bear, webelos, aol, sibling, adult',
    },
  )
  rank: string;

  @ApiProperty({
    example: 'cub',
    description:
      'The racer type category, valid values are cub, sibling, adult',
  })
  @IsString()
  @IsIn(['cub', 'sibling', 'adult'], {
    message: 'racerType must be one of: cub, sibling, adult',
  })
  racerType?: string;

  @ApiPropertyOptional({
    example: '380',
    description:
      'The pack number. Required for cubs when the event is multi-pack.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(30, { message: 'pack must be 30 characters or fewer' })
  pack?: string;
}

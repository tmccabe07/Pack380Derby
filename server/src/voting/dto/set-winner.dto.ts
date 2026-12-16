import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, MaxLength } from 'class-validator';

export class SetWinnerDto {
  @ApiProperty({ description: 'ID of the car the organizer picks as winner' })
  @IsInt()
  carId: number;

  @ApiProperty({
    description: 'Why the organizer overrode the vote count (organizer only)',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

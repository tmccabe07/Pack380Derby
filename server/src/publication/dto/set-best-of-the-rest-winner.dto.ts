import { ApiProperty } from '@nestjs/swagger';
import { IsInt, ValidateIf } from 'class-validator';

export class SetBestOfTheRestWinnerDto {
  @ApiProperty({
    description: 'The tied car chosen as the winner, or null to clear it',
    nullable: true,
    type: Number,
  })
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  carId: number | null;
}

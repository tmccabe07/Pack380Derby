import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class SetRoundPublishedDto {
  @ApiProperty({
    description:
      'Whether families can see this round’s totals and places. Unpublishing is always allowed.',
  })
  @IsBoolean()
  published: boolean;
}

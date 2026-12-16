import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class SetPublishedDto {
  @ApiProperty({
    description: 'Whether the category winner shows on the public results',
  })
  @IsBoolean()
  published: boolean;
}

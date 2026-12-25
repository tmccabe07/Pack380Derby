import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DataVersionService } from './data-version.service';

@ApiTags('data-version')
@ApiBearerAuth('bearer')
@Controller('data-version')
export class DataVersionController {
  constructor(private readonly version: DataVersionService) {}

  @Get()
  @ApiOperation({
    summary: 'A stamp that changes when data changes',
    description:
      'Screens poll this and reload only when the value is different (#89).',
  })
  get(): { version: string } {
    return { version: this.version.current() };
  }
}

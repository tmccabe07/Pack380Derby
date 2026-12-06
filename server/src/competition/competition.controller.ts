import { Controller, Get, Put, Body } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { CompetitionService } from './competition.service';
import { UpdateCompetitionConfigDto } from './dto/update-competition-config.dto';

// Validation errors are thrown by the service as BadRequestException (400);
// anything else (e.g. a database failure) surfaces as a 500.
@ApiTags('competition')
@ApiBearerAuth('bearer')
@Controller('competition')
export class CompetitionController {
  constructor(private readonly competitionService: CompetitionService) {}

  @Get('config')
  @ApiOperation({ summary: 'Get competition configuration' })
  @ApiResponse({ status: 200, description: 'Current lanes and multipliers' })
  getConfig() {
    return this.competitionService.getConfig();
  }

  @Put('config')
  @ApiOperation({
    summary: 'Update competition configuration',
    description: 'Partial update; omitted fields keep their current values.',
  })
  @ApiResponse({ status: 200, description: 'Updated lanes and multipliers' })
  @ApiResponse({ status: 400, description: 'Invalid configuration' })
  updateConfig(@Body() dto: UpdateCompetitionConfigDto) {
    return this.competitionService.updateConfig(dto);
  }
}

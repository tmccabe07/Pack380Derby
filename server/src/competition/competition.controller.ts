import { Controller, Get, Put, Body } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { CompetitionService } from './competition.service';
import { UpdateCompetitionConfigDto } from './dto/update-competition-config.dto';
import { CurrentHeatService } from './current-heat.service';
import { SetCurrentHeatDto } from './dto/set-current-heat.dto';

// Validation errors are thrown by the service as BadRequestException (400);
// anything else (e.g. a database failure) surfaces as a 500.
@ApiTags('competition')
@ApiBearerAuth('bearer')
@Controller('competition')
export class CompetitionController {
  constructor(
    private readonly competitionService: CompetitionService,
    private readonly currentHeatService: CurrentHeatService,
  ) {}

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

  // Anyone signed in can read the pointer, so a display can follow it with
  // the participant password; only organizers can move it.
  @Get('current-heat')
  @ApiOperation({
    summary: 'The heat on the track now',
    description:
      'Moved forward when the scorer uses "Save and next heat". `current` is null until it is first set, or if its race was deleted.',
  })
  @ApiResponse({
    status: 200,
    description: 'The current heat with its cars, or null',
  })
  async getCurrentHeat() {
    return { current: await this.currentHeatService.get() };
  }

  @Put('current-heat')
  @ApiOperation({ summary: 'Set the heat on the track now' })
  @ApiResponse({ status: 200, description: 'The new current heat' })
  @ApiResponse({ status: 404, description: 'No such heat' })
  async setCurrentHeat(@Body() dto: SetCurrentHeatDto) {
    return {
      current: await this.currentHeatService.set(dto.raceId, dto.heatId),
    };
  }
}

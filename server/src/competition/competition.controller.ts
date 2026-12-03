import { Controller, Get, Post, Put, Body } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { CompetitionService } from './competition.service';
import { UpdateCompetitionConfigDto } from './dto/update-competition-config.dto';
import { SetLanesDto } from './dto/set-lanes.dto';
import { SetTotalLanesDto } from './dto/set-total-lanes.dto';
import { SetUsableLanesDto } from './dto/set-usable-lanes.dto';
import { SetMultiplierDto } from './dto/set-multiplier.dto';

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

  // ---------------------------------------------------------------------
  // Legacy routes, kept as thin aliases of /competition/config until the app
  // is switched over. Response shapes are unchanged.
  // ---------------------------------------------------------------------

  @Get('laneconfig')
  @ApiOperation({ summary: 'Get lane configuration', deprecated: true })
  getLaneConfiguration() {
    return this.laneView();
  }

  @Post('laneconfig')
  @ApiOperation({ summary: 'Set lane configuration', deprecated: true })
  setLaneConfiguration(@Body() dto: SetLanesDto) {
    return this.updateLanes(dto);
  }

  @Put('laneconfig')
  @ApiOperation({ summary: 'Update lane configuration', deprecated: true })
  updateLaneConfiguration(@Body() dto: SetLanesDto) {
    return this.updateLanes(dto);
  }

  @Get('total-lanes')
  @ApiOperation({ summary: 'Get total number of lanes', deprecated: true })
  getTotalLanes() {
    return { numLanes: this.competitionService.getNumLanes() };
  }

  @Post('total-lanes')
  @ApiOperation({ summary: 'Set total number of lanes', deprecated: true })
  setTotalLanes(@Body() dto: SetTotalLanesDto) {
    return this.updateLanes({ numLanes: dto.numLanes });
  }

  @Put('total-lanes')
  @ApiOperation({ summary: 'Update total number of lanes', deprecated: true })
  updateTotalLanes(@Body() dto: SetTotalLanesDto) {
    return this.updateLanes({ numLanes: dto.numLanes });
  }

  @Get('usable-lanes')
  @ApiOperation({ summary: 'Get usable lanes', deprecated: true })
  getUsableLanes() {
    const { usableLanes, usableLaneCount } = this.laneView();
    return { usableLanes, usableLaneCount };
  }

  @Post('usable-lanes')
  @ApiOperation({ summary: 'Set usable lanes', deprecated: true })
  setUsableLanes(@Body() dto: SetUsableLanesDto) {
    return this.updateUsableLanes(dto);
  }

  @Put('usable-lanes')
  @ApiOperation({ summary: 'Update usable lanes', deprecated: true })
  async updateUsableLanes(@Body() dto: SetUsableLanesDto) {
    const { usableLanes, usableLaneCount } = await this.updateLanes({
      usableLanes: dto.usableLanes,
    });
    return { usableLanes, usableLaneCount };
  }

  @Get('multipliers')
  @ApiOperation({ summary: 'Get race multipliers', deprecated: true })
  getMultipliers() {
    return this.competitionService.getMultipliers();
  }

  @Get('semifinal-multiplier')
  @ApiOperation({ summary: 'Get semifinal multiplier', deprecated: true })
  getSemifinalMultiplier() {
    return {
      semifinalMultiplier: this.competitionService.getSemifinalMultiplier(),
    };
  }

  @Post('semifinal-multiplier')
  @ApiOperation({ summary: 'Set semifinal multiplier', deprecated: true })
  setSemifinalMultiplier(@Body() dto: SetMultiplierDto) {
    return this.updateSemifinalMultiplier(dto);
  }

  @Put('semifinal-multiplier')
  @ApiOperation({ summary: 'Update semifinal multiplier', deprecated: true })
  async updateSemifinalMultiplier(@Body() dto: SetMultiplierDto) {
    const { semifinalMultiplier } = await this.competitionService.updateConfig({
      semifinalMultiplier: dto.multiplier,
    });
    return { semifinalMultiplier };
  }

  @Get('final-multiplier')
  @ApiOperation({ summary: 'Get final multiplier', deprecated: true })
  getFinalMultiplier() {
    return { finalMultiplier: this.competitionService.getFinalMultiplier() };
  }

  @Post('final-multiplier')
  @ApiOperation({ summary: 'Set final multiplier', deprecated: true })
  setFinalMultiplier(@Body() dto: SetMultiplierDto) {
    return this.updateFinalMultiplier(dto);
  }

  @Put('final-multiplier')
  @ApiOperation({ summary: 'Update final multiplier', deprecated: true })
  async updateFinalMultiplier(@Body() dto: SetMultiplierDto) {
    const { finalMultiplier } = await this.competitionService.updateConfig({
      finalMultiplier: dto.multiplier,
    });
    return { finalMultiplier };
  }

  /** Lane-only view returned by the legacy lane routes. */
  private laneView() {
    const { numLanes, usableLanes, usableLaneCount } =
      this.competitionService.getConfig();
    return { numLanes, usableLanes, usableLaneCount };
  }

  private async updateLanes(changes: {
    numLanes?: number;
    usableLanes?: number[];
  }) {
    const { numLanes, usableLanes, usableLaneCount } =
      await this.competitionService.updateConfig(changes);
    return { numLanes, usableLanes, usableLaneCount };
  }
}

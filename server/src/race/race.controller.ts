import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Put,
  Param,
  Delete,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  ParseIntPipe,
  NotFoundException,
  Req,
} from '@nestjs/common';
import {
  ApiOperation,
  ApiCreatedResponse,
  ApiBadRequestResponse,
  ApiResponse,
  ApiTags,
  ApiConsumes,
  ApiBody,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { RaceService } from './race.service';
import { Role } from '../common/auth/access';
import { RacerType } from '../common/types/race.types';
import type { RequestWithRole } from '../common/auth/access';
import { CreateRaceDto } from './dto/create-race.dto';
import { UpdateRaceDto } from './dto/update-race.dto';
import { Race } from '@prisma/client';
import { RaceResponseDto } from './dto/race-response.dto';
import { FinalStatusResponseDto } from './dto/final-status-response.dto';
import { SaveHeatResultsDto } from './dto/save-heat-results.dto';

@ApiTags('race')
@ApiBearerAuth('bearer')
@Controller('race')
export class RaceController {
  constructor(private readonly raceService: RaceService) {}

  @Get()
  @ApiOperation({ summary: 'Get all races' })
  @ApiResponse({
    status: 200,
    description: 'List of all races',
    type: RaceResponseDto,
    isArray: true,
  })
  async findAll(): Promise<Race[]> {
    return await this.raceService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get race by race id' })
  @ApiResponse({
    status: 200,
    description: 'The found race',
    type: RaceResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Race not found' })
  async findOne(@Param('id') id: string): Promise<Race> {
    const race = await this.raceService.findOne(+id);
    if (!race) {
      throw new NotFoundException(`Race with ${id} does not exist.`);
    }
    return race;
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update race by race id' })
  @ApiResponse({
    status: 200,
    description: 'The updated race',
    type: RaceResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Race not found' })
  async update(@Param('id') id: string, @Body() updateRaceDto: UpdateRaceDto) {
    const race = await this.raceService.update(+id, updateRaceDto);
    if (!race) {
      throw new NotFoundException(`Race with ${id} does not exist.`);
    }
    return race;
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete race by race id',
    description:
      'Deletes the race and its heats. Refused with 409 if a later stage, dead heat or run-off was created from it.',
  })
  @ApiResponse({
    status: 200,
    description: 'The deleted race',
    type: RaceResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Race not found' })
  @ApiResponse({
    status: 409,
    description: 'A later stage was built from this race; delete that first',
  })
  async remove(@Param('id') id: string) {
    const race = await this.raceService.remove(+id);
    if (!race) {
      throw new NotFoundException(`Race with ${id} does not exist.`);
    }
    return race;
  }

  @Delete('deleteall/clear')
  @ApiOperation({ summary: 'Clear race table and restart id sequence' })
  async clearRaceTable(): Promise<string> {
    return await this.raceService.clearRaceTable();
  }

  @Post()
  @ApiOperation({
    summary: 'Create race and heats for a specific stage',
    description:
      'Creates races for the specified stage (raceType). Use raceType=10 for preliminary, raceType=20 for semifinal, raceType=30 for final. If deadheats are needed, they will be created automatically. Re-call with the same raceType after resolving deadheats to create the intended stage. Once a final exists, re-calling with raceType=30 creates a run-off for every group of cars still tied for a place in the final.',
  })
  @ApiCreatedResponse({
    description: 'Race created successfully',
    type: RaceResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Bad Request' })
  async createRaceAndHeats(@Body() createRaceDto: CreateRaceDto) {
    return await this.raceService.createRaceAndHeats(createRaceDto);
  }

  @Post('regenerate-preliminary')
  @ApiOperation({
    summary: 'Regenerate unscored preliminary rounds (late entry)',
    description:
      "Deletes the division's preliminary rounds that have no scored lanes and rebuilds them with lane rotation for every current car, continuing from the rounds already scored. Refused with 409 once a later stage exists.",
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        racerType: { type: 'string', enum: ['cub', 'sibling', 'adult'] },
      },
      required: ['racerType'],
    },
  })
  @ApiResponse({
    status: 201,
    description: 'The regenerated rounds',
    type: RaceResponseDto,
    isArray: true,
  })
  @ApiResponse({
    status: 400,
    description: 'No unscored rounds, or bad racerType',
  })
  @ApiResponse({ status: 409, description: 'A later stage exists' })
  async regeneratePreliminary(@Body('racerType') racerType: string) {
    if (!['cub', 'sibling', 'adult'].includes(racerType)) {
      throw new BadRequestException(
        'racerType must be one of: cub, sibling, adult',
      );
    }
    return await this.raceService.regeneratePreliminaryRounds(
      racerType as RacerType,
    );
  }

  @Post('import')
  @ApiOperation({ summary: 'Import racers from CSV file' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'CSV file containing race data',
        },
      },
    },
  })
  @UseInterceptors(FileInterceptor('file'))
  async importRacers(
    @UploadedFile() file: Express.Multer.File,
  ): Promise<{ success: number; failed: number; errors: string[] }> {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }

    if (file.mimetype !== 'text/csv') {
      throw new BadRequestException('File must be a CSV');
    }

    return this.raceService.importRacesFromCSV(file.buffer);
  }

  @Get(':id/heats')
  @ApiOperation({ summary: 'Get all heats for a specific race' })
  @ApiResponse({
    status: 200,
    description: 'All heat lanes for the specified race',
    isArray: true,
  })
  async findHeatsForRace(@Param('id', ParseIntPipe) id: number) {
    // First verify the race exists
    const race = await this.raceService.findOne(id);
    if (!race) {
      throw new NotFoundException(`Race with ID ${id} does not exist.`);
    }

    const heats = await this.raceService.findHeatsForRace(id);

    return heats;
  }

  @Get(':raceId/heat/:heatId')
  @ApiOperation({ summary: 'Get heat lanes for a specific heat within a race' })
  @ApiResponse({
    status: 200,
    description: 'Heat lanes for the specified heat and race',
    isArray: true,
  })
  async findHeatLanesByHeatAndRace(
    @Param('raceId', ParseIntPipe) raceId: number,
    @Param('heatId', ParseIntPipe) heatId: number,
  ) {
    // First verify the race exists
    const race = await this.raceService.findOne(raceId);
    if (!race) {
      throw new NotFoundException(`Race with ID ${raceId} does not exist.`);
    }

    const heatLanes = await this.raceService.findHeatLanesByHeatAndRace(
      heatId,
      raceId,
    );

    if (heatLanes.length === 0) {
      throw new NotFoundException(
        `No heat lanes found for heat ID ${heatId} in race ID ${raceId}.`,
      );
    }

    return heatLanes;
  }

  @Put(':raceId/heat/:heatId/results')
  @ApiOperation({
    summary: 'Save the places for every car in a heat together',
    description:
      'All lanes are saved, or none are. Every car in the heat needs a place from 1 to the number of cars, with no two cars sharing a place.',
  })
  @ApiResponse({
    status: 200,
    description: 'The heat lanes with their saved places',
    isArray: true,
  })
  @ApiBadRequestResponse({
    description:
      'A car is missing a place, or places are repeated or out of range',
  })
  async saveHeatResults(
    @Param('raceId', ParseIntPipe) raceId: number,
    @Param('heatId', ParseIntPipe) heatId: number,
    @Body() body: SaveHeatResultsDto,
  ) {
    const lanes = await this.raceService.saveHeatResults(
      raceId,
      heatId,
      body.results,
    );
    if (!lanes) {
      throw new NotFoundException(
        `No heat lanes found for heat ID ${heatId} in race ID ${raceId}.`,
      );
    }
    return lanes;
  }

  @Get(':raceId/heat/:heatId/next')
  @ApiOperation({
    summary: 'Next heat to score in the same stage and division',
    description:
      'The first unscored heat after this one, or an earlier one that was skipped. `next` is null when every other heat is scored.',
  })
  async findNextHeat(
    @Param('raceId', ParseIntPipe) raceId: number,
    @Param('heatId', ParseIntPipe) heatId: number,
  ) {
    const next = await this.raceService.findNextUnscoredHeat(raceId, heatId);
    if (next === undefined) {
      throw new NotFoundException(`Race with ID ${raceId} does not exist.`);
    }
    return { next };
  }

  @Get(':id/later-races')
  @ApiOperation({
    summary: 'Races already created from this race’s results',
    description:
      'The next stage, dead heat or run-off in the same division created after this race. Changing this race’s places does not change who is in them.',
  })
  @ApiResponse({ status: 200, type: RaceResponseDto, isArray: true })
  async findLaterRaces(@Param('id', ParseIntPipe) id: number) {
    const races = await this.raceService.findRacesBuiltFrom(id);
    if (!races) {
      throw new NotFoundException(`Race with ID ${id} does not exist.`);
    }
    return races;
  }

  @Get('final-status/:racerType')
  @ApiOperation({
    summary: "Where a division's final stands and whether it needs a run-off",
    description:
      'Tells the app what an organizer needs to do next to settle the final: score it, score a run-off, or create a run-off for the listed ties. Also lists the places each run-off heat decides.',
  })
  @ApiResponse({ status: 200, type: FinalStatusResponseDto })
  @ApiBadRequestResponse({ description: 'Unknown racer type' })
  async getFinalStatus(
    @Param('racerType') racerType: string,
    @Req() request: RequestWithRole,
  ): Promise<FinalStatusResponseDto> {
    const normalized = racerType.toLowerCase();
    if (!['cub', 'sibling', 'adult'].includes(normalized)) {
      throw new BadRequestException(
        `Unknown racer type "${racerType}". Use cub, sibling or adult.`,
      );
    }
    // Ties and the places run-offs decide reveal the standings, so participants
    // only see them once the organizer publishes the final (#97).
    if (
      request.role !== Role.Organizer &&
      !(await this.raceService.isFinalPublished(normalized))
    ) {
      return { nextStep: 'no-final', ties: [], runoffHeats: [] };
    }
    return this.raceService.getFinalStatus(normalized);
  }

  @Get('round/:raceType')
  @ApiOperation({
    summary: 'Get all races for a specific round (race type filter only)',
  })
  @ApiResponse({
    status: 200,
    description: 'All races for the specified race type',
    type: RaceResponseDto,
    isArray: true,
  })
  async findRoundByRaceType(@Param('raceType', ParseIntPipe) raceType: number) {
    const races = await this.raceService.findRoundByRaceType(raceType);

    if (races.length === 0) {
      throw new NotFoundException(`No races found for race type ${raceType}.`);
    }
    return races;
  }

  @Get('round/:raceType/:racerType')
  @ApiOperation({
    summary:
      'Get all races for a specific round (race type and racer type combination)',
  })
  @ApiResponse({
    status: 200,
    description: 'All races for the specified round',
    type: RaceResponseDto,
    isArray: true,
  })
  async findRoundByRaceTypeAndRacerType(
    @Param('raceType', ParseIntPipe) raceType: number,
    @Param('racerType') racerType: string,
  ) {
    const races = await this.raceService.findRoundByRaceTypeAndRacerType(
      raceType,
      racerType,
    );

    if (races.length === 0) {
      throw new NotFoundException(
        `No races found for race type ${raceType} and racer type ${racerType}.`,
      );
    }

    return races;
  }
}

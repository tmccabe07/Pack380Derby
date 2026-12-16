import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PublicationService, RoundPublication } from './publication.service';
import { SetRoundPublishedDto } from './dto/set-round-published.dto';
import { SetBestOfTheRestWinnerDto } from './dto/set-best-of-the-rest-winner.dto';

@ApiTags('publication')
@ApiBearerAuth('bearer')
@Controller('publication')
export class PublicationController {
  constructor(private readonly publication: PublicationService) {}

  @Get()
  @ApiOperation({
    summary: 'Which semifinal and final results are published, per division',
  })
  list(): Promise<RoundPublication[]> {
    return this.publication.list();
  }

  @Get('best-of-the-rest')
  @ApiOperation({ summary: 'Whether Best of the Rest results are published' })
  async bestOfTheRest(): Promise<{ published: boolean }> {
    return { published: await this.publication.isBestOfTheRestPublished() };
  }

  // Declared before ':racerType/:stage' so the path isn't read as a division.
  @Put('best-of-the-rest')
  @ApiOperation({
    summary: 'Publish or unpublish Best of the Rest',
    description:
      'Organizer only. Publishing is refused until the cub semifinal and final are fully scored and any final run-off is done.',
  })
  async setBestOfTheRest(
    @Body() body: SetRoundPublishedDto,
  ): Promise<{ published: boolean }> {
    return {
      published: await this.publication.setBestOfTheRest(body.published),
    };
  }

  @Put('best-of-the-rest/winner/:rank')
  @ApiOperation({
    summary: 'Choose the winner of a tied Best of the Rest rank',
    description:
      'Organizer only. The car must be one of the cars currently tied for the rank. Send carId null to clear the choice.',
  })
  async setBestOfTheRestWinner(
    @Param('rank') rank: string,
    @Body() body: SetBestOfTheRestWinnerDto,
  ): Promise<Record<string, number>> {
    return this.publication.setBestOfTheRestWinner(rank, body.carId);
  }

  @Put(':racerType/:stage')
  @ApiOperation({
    summary: 'Publish or unpublish a division’s semifinal (20) or final (30)',
    description:
      'Organizer only. Publishing is refused while heats are unscored or the final has ties needing a run-off.',
  })
  set(
    @Param('racerType') racerType: string,
    @Param('stage', ParseIntPipe) stage: number,
    @Body() body: SetRoundPublishedDto,
  ): Promise<RoundPublication[]> {
    return this.publication.set(racerType, stage, body.published);
  }
}

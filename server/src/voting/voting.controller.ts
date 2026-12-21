import {
  Controller,
  Get,
  Post,
  Patch,
  Put,
  Body,
  Param,
  Delete,
  ParseIntPipe,
  NotFoundException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiBody,
  ApiBearerAuth,
} from '@nestjs/swagger';
import {
  CategoryResult,
  PublicVoteCategory,
  PublishedWinner,
  VotingService,
} from './voting.service';
import { SetWinnerDto } from './dto/set-winner.dto';
import { SetPublishedDto } from './dto/set-published.dto';
import { OrganizerOnly, ParticipantAllowed } from '../common/auth/access';
import { CreateVoteDto } from './dto/create-vote.dto';
import { CreateVoteCategoryDto } from './dto/create-vote-category.dto';
import { UpdateVoteCategoryDto } from './dto/update-vote-category.dto';
import { Vote, VoteCategory } from '@prisma/client';
import { VoteResponseDto } from './dto/vote-response.dto';
import { VoteCategoryResponseDto } from './dto/vote-category-response.dto';

@ApiTags('voting')
@ApiBearerAuth('bearer')
// Vote totals and other people's votes are organizer only. Participants can
// read the categories and their own votes (GET voter/:voterId).
@Controller('voting')
export class VotingController {
  constructor(private readonly votingService: VotingService) {}

  @Post('category')
  @ApiOperation({ summary: 'Create a new voting category' })
  @ApiBody({ type: CreateVoteCategoryDto })
  @ApiResponse({
    status: 201,
    description: 'The voting category has been successfully created.',
    type: VoteCategoryResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Bad Request.' })
  async createCategory(
    @Body() createVoteCategoryDto: CreateVoteCategoryDto,
  ): Promise<VoteCategory> {
    return this.votingService.createCategory(createVoteCategoryDto);
  }

  @Get('category')
  @ApiOperation({ summary: 'Get all voting categories' })
  @ApiResponse({
    status: 200,
    description: 'Return all voting categories',
    type: VoteCategoryResponseDto,
    isArray: true,
  })
  async getCategories(): Promise<PublicVoteCategory[]> {
    return this.votingService.getCategories();
  }

  @Get('category-with-votes')
  @OrganizerOnly()
  @ApiOperation({ summary: 'Get all categories with their votes' })
  @ApiResponse({
    status: 200,
    description: 'Return all categories with their associated votes',
    type: VoteCategoryResponseDto,
    isArray: true,
  })
  async getCategoriesWithVotes(): Promise<VoteCategory[]> {
    return this.votingService.getCategoriesWithVotes();
  }

  // Participants cast votes; everything else that changes voting data is
  // organizer only.
  @Post()
  @ParticipantAllowed()
  @ApiOperation({ summary: 'Create a new vote' })
  @ApiBody({ type: CreateVoteDto })
  @ApiResponse({
    status: 201,
    description: 'The vote has been successfully created.',
    type: VoteResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Bad Request.' })
  async createVote(@Body() createVoteDto: CreateVoteDto): Promise<Vote> {
    return this.votingService.createVote(createVoteDto);
  }

  @Get()
  @OrganizerOnly()
  @ApiOperation({ summary: 'Get all votes' })
  @ApiResponse({
    status: 200,
    description: 'Return all votes',
    type: VoteResponseDto,
    isArray: true,
  })
  async findAll(): Promise<Vote[]> {
    return this.votingService.findAll();
  }

  @Get('category/:categoryId')
  @OrganizerOnly()
  @ApiOperation({ summary: 'Get votes by category ID' })
  @ApiParam({
    name: 'categoryId',
    type: 'number',
    description: 'ID of the voting category',
  })
  @ApiResponse({
    status: 200,
    description: 'Return votes for the specified category',
    type: VoteResponseDto,
    isArray: true,
  })
  @ApiResponse({ status: 404, description: 'Category not found' })
  async getVotesByCategoryId(
    @Param('categoryId', ParseIntPipe) categoryId: number,
  ): Promise<Vote[]> {
    return this.votingService.getVotesByCategoryId(categoryId);
  }

  // These two literal routes must stay above GET :id, or "results" and
  // "winners" would be read as a vote id.
  @Get('results')
  @OrganizerOnly()
  @ApiOperation({
    summary:
      "Organizer results per category: totals, ties, override and published state (People's Choice)",
  })
  async getResults(): Promise<CategoryResult[]> {
    return this.votingService.getResultsForOrganizer();
  }

  @Get('winners')
  @ApiOperation({
    summary:
      "Winners of published categories only (People's Choice). No vote counts.",
  })
  async getPublishedWinners(): Promise<PublishedWinner[]> {
    return this.votingService.getPublishedWinners();
  }

  @Get(':id')
  @OrganizerOnly()
  @ApiOperation({ summary: 'Get a vote by ID' })
  @ApiParam({ name: 'id', type: 'number', description: 'ID of the vote' })
  @ApiResponse({
    status: 200,
    description: 'Return the vote',
    type: VoteResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Vote not found' })
  async findOne(@Param('id', ParseIntPipe) id: number): Promise<Vote> {
    const vote = await this.votingService.findOne(id);
    if (!vote) {
      throw new NotFoundException(`Vote with ${id} does not exist.`);
    }
    return vote;
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a vote' })
  @ApiParam({
    name: 'id',
    type: 'number',
    description: 'ID of the vote to delete',
  })
  @ApiResponse({
    status: 200,
    description: 'Vote has been successfully deleted',
    type: VoteResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Vote not found' })
  async remove(@Param('id', ParseIntPipe) id: number): Promise<Vote> {
    // Check first: deleting a missing row makes Prisma throw, which would
    // surface as a 500 instead of a 404.
    const vote = await this.votingService.findOne(id);
    if (!vote) {
      throw new NotFoundException(`Vote with ${id} does not exist.`);
    }
    return this.votingService.remove(id);
  }

  @Get('car/:carId')
  @OrganizerOnly()
  @ApiOperation({ summary: 'Get votes by car ID' })
  @ApiParam({ name: 'carId', type: 'number', description: 'ID of the car' })
  @ApiResponse({
    status: 200,
    description: 'Return votes for the specified car',
    type: VoteResponseDto,
    isArray: true,
  })
  @ApiResponse({ status: 404, description: 'Car not found' })
  async getVotesByCarId(
    @Param('carId', ParseIntPipe) carId: number,
  ): Promise<Vote[]> {
    return this.votingService.getVotesByCarId(carId);
  }

  @Get('voter/:voterId')
  @ApiOperation({ summary: 'Get votes by voter ID' })
  @ApiParam({ name: 'voterId', type: 'number', description: 'ID of the voter' })
  @ApiResponse({
    status: 200,
    description: 'Return votes for the specified voter',
    type: VoteResponseDto,
    isArray: true,
  })
  @ApiResponse({ status: 404, description: 'Voter not found' })
  async getVotesByVoterId(
    @Param('voterId', ParseIntPipe) voterId: number,
  ): Promise<Vote[]> {
    return this.votingService.getVotesByVoterId(voterId);
  }

  @Patch('category/:id')
  @ApiOperation({ summary: 'Update a voting category' })
  @ApiParam({
    name: 'id',
    type: 'number',
    description: 'ID of the voting category to update',
  })
  @ApiBody({ type: UpdateVoteCategoryDto })
  @ApiResponse({
    status: 200,
    description: 'The voting category has been successfully updated.',
    type: VoteCategoryResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Category not found.' })
  @ApiResponse({ status: 400, description: 'Bad Request.' })
  async updateCategory(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateVoteCategoryDto: UpdateVoteCategoryDto,
  ): Promise<VoteCategory> {
    return this.votingService.updateCategory(id, updateVoteCategoryDto);
  }

  @Get('category/:categoryId/scores')
  @OrganizerOnly()
  @ApiOperation({
    summary: 'Get sum of vote scores by car for a specific category',
  })
  @ApiParam({
    name: 'categoryId',
    type: 'number',
    description: 'ID of the voting category',
  })
  @ApiResponse({
    status: 200,
    description: 'Returns total scores for each car in the category',
  })
  @ApiResponse({ status: 404, description: 'Category not found' })
  async getSumScoresByCategory(
    @Param('categoryId', ParseIntPipe) categoryId: number,
  ) {
    return this.votingService.getSumScoresByCategory(categoryId);
  }

  @Put('category/:id/winner')
  @ApiOperation({ summary: 'Override the winner of a voting category' })
  @ApiBody({ type: SetWinnerDto })
  @ApiResponse({ status: 400, description: 'Car not found.' })
  @ApiResponse({ status: 404, description: 'Category not found.' })
  async setWinner(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SetWinnerDto,
  ): Promise<VoteCategory> {
    return this.votingService.setWinnerOverride(id, dto.carId, dto.note);
  }

  @Delete('category/:id/winner')
  @ApiOperation({
    summary: 'Remove the winner override and go back to the vote count',
  })
  @ApiResponse({ status: 404, description: 'Category not found.' })
  async clearWinner(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<VoteCategory> {
    return this.votingService.clearWinnerOverride(id);
  }

  @Put('category/:id/published')
  @ApiOperation({
    summary: 'Publish or unpublish a category winner on the public results',
  })
  @ApiBody({ type: SetPublishedDto })
  @ApiResponse({ status: 400, description: 'Tied or no votes, so no winner.' })
  @ApiResponse({ status: 404, description: 'Category not found.' })
  async setPublished(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SetPublishedDto,
  ): Promise<VoteCategory> {
    return this.votingService.setPublished(id, dto.published);
  }

  @Delete('category/:id')
  @ApiOperation({ summary: 'Delete a voting category and all its votes' })
  @ApiParam({
    name: 'id',
    type: 'number',
    description: 'ID of the voting category to delete',
  })
  @ApiResponse({
    status: 200,
    description: 'The voting category has been successfully deleted.',
    type: VoteCategoryResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Category not found.' })
  async deleteCategory(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<VoteCategory> {
    return this.votingService.deleteCategory(id);
  }
}

import { Module } from '@nestjs/common';
import { CompetitionController } from './competition.controller';
import { CompetitionService } from './competition.service';
import { PrismaService } from '../prisma/prisma.service';
import { CurrentHeatService } from './current-heat.service';

@Module({
  controllers: [CompetitionController],
  providers: [CompetitionService, CurrentHeatService, PrismaService],
  exports: [CompetitionService],
})
export class CompetitionModule {}

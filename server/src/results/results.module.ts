import { Module } from '@nestjs/common';
import { ResultsService } from './results.service';
import { PrismaService } from '../prisma/prisma.service';
import { PublicationModule } from '../publication/publication.module';
import { ResultsController } from './results.controller';

@Module({
  imports: [PublicationModule],
  controllers: [ResultsController],
  providers: [ResultsService, PrismaService],
  exports: [ResultsModule],
})
export class ResultsModule {}

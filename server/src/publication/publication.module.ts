import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RaceModule } from '../race/race.module';
import { PublicationController } from './publication.controller';
import { PublicationService } from './publication.service';

@Module({
  imports: [RaceModule],
  controllers: [PublicationController],
  providers: [PublicationService, PrismaService],
  exports: [PublicationService],
})
export class PublicationModule {}

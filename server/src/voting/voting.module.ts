import { Module } from '@nestjs/common';
import { VotingController } from './voting.controller';
import { VotingService } from './voting.service';
import { CarPhotoService } from '../car/car-photo.service';
import { PhotoStore } from '../photos/photo-store';
import { PrismaService } from '../prisma/prisma.service';

@Module({
  controllers: [VotingController],
  providers: [VotingService, CarPhotoService, PhotoStore, PrismaService],
  exports: [VotingService],
})
export class VotingModule {}

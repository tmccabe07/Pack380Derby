import { Module } from '@nestjs/common';
import { CarService } from './car.service';
import { PrismaService } from '../prisma/prisma.service';
import { CarPhotoService } from './car-photo.service';
import { CarController } from './car.controller';

@Module({
  controllers: [CarController],
  providers: [CarService, CarPhotoService, PrismaService],
  exports: [CarService],
})
export class CarModule {}

import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AdminController } from './admin.controller';
import { BackupService } from './backup.service';
import { ExportService } from './export.service';

@Module({
  controllers: [AdminController],
  providers: [BackupService, ExportService, PrismaService],
})
export class AdminModule {}

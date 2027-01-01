import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { OrganizerOnly } from '../common/auth/access';
import { BackupService } from './backup.service';
import { ExportService } from './export.service';

const today = () => new Date().toISOString().slice(0, 10);

// Everything here exposes or replaces the whole event's data, including
// names, so every route is organizer only (GET routes included).
@ApiTags('admin')
@ApiBearerAuth('bearer')
@OrganizerOnly()
@Controller('admin')
export class AdminController {
  constructor(
    private readonly backups: BackupService,
    private readonly exports: ExportService,
  ) {}

  @Get('backup')
  @ApiOperation({
    summary: 'Download a full backup as JSON',
    description:
      'All racers, cars (without photos), races, heats, votes and competition settings.',
  })
  async backup(@Res({ passthrough: true }) res: Response) {
    const backup = await this.backups.createBackup();
    res.set(
      'Content-Disposition',
      `attachment; filename="pack380-derby-backup-${today()}.json"`,
    );
    return backup;
  }

  @Post('restore')
  @ApiOperation({
    summary: 'Restore a backup into an empty database',
    description:
      'Send the backup file and confirm=RESTORE as multipart form data. Refused with 409 if the database already has racers, cars or races. All or nothing.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        confirm: { type: 'string', example: 'RESTORE' },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 200 * 1024 * 1024 } }),
  )
  async restore(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body('confirm') confirm: string,
  ) {
    if (!file) throw new BadRequestException('No backup file uploaded');
    let raw: unknown;
    try {
      raw = JSON.parse(file.buffer.toString('utf-8'));
    } catch {
      throw new BadRequestException('The file is not valid JSON.');
    }
    return this.backups.restore(raw, confirm ?? '');
  }

  @Get('export/racers.csv')
  @ApiOperation({ summary: 'Export racers as CSV' })
  async racersCsv(@Res({ passthrough: true }) res: Response) {
    return this.csv(res, 'racers', await this.exports.racersCsv());
  }

  @Get('export/cars.csv')
  @ApiOperation({ summary: 'Export cars as CSV (without photos)' })
  async carsCsv(@Res({ passthrough: true }) res: Response) {
    return this.csv(res, 'cars', await this.exports.carsCsv());
  }

  @Get('export/results.csv')
  @ApiOperation({ summary: 'Export every heat lane and its place as CSV' })
  async resultsCsv(@Res({ passthrough: true }) res: Response) {
    return this.csv(res, 'results', await this.exports.resultsCsv());
  }

  private csv(res: Response, name: string, body: string): string {
    res.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="pack380-derby-${name}-${today()}.csv"`,
    });
    return body;
  }
}

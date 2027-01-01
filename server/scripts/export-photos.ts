#!/usr/bin/env ts-node
// Downloads every car photo. Usage: export-photos.ts [folder]
import { PrismaClient } from '@prisma/client';
import * as path from 'path';
import { exportPhotos } from '../src/photos/photo-files';
import { PhotoStore } from '../src/photos/photo-store';

const prisma = new PrismaClient();

async function main() {
  const dir = path.resolve(
    process.argv[2] ?? path.join(__dirname, '../../data/photos'),
  );
  const { exported, missing } = await exportPhotos(
    prisma,
    new PhotoStore(),
    dir,
  );
  console.log(`Saved ${exported} photos to ${dir}`);
  if (missing.length) {
    console.error(`No photo could be read for cars: ${missing.join(', ')}`);
    process.exitCode = 1;
  }
}

void main().finally(() => prisma.$disconnect());

#!/usr/bin/env ts-node
// Puts exported photos back on their cars. Usage: import-photos.ts [folder]
import { PrismaClient } from '@prisma/client';
import * as path from 'path';
import { importPhotos } from '../src/photos/photo-files';
import { PhotoStore } from '../src/photos/photo-store';

const prisma = new PrismaClient();

async function main() {
  const dir = path.resolve(
    process.argv[2] ?? path.join(__dirname, '../../data/photos'),
  );
  const store = new PhotoStore();
  const { imported, unknown } = await importPhotos(prisma, store, dir);
  console.log(
    `Restored ${imported} photos to ${store.enabled ? 'Vercel Blob' : 'the database'}`,
  );
  if (unknown.length) {
    console.error(`No car, or no full photo, for ids: ${unknown.join(', ')}`);
    process.exitCode = 1;
  }
}

void main().finally(() => prisma.$disconnect());

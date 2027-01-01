#!/usr/bin/env ts-node
import { PrismaClient } from '@prisma/client';
import { PhotoStore } from '../src/photos/photo-store';
import { photoKeys } from '../src/photos/save-photo';

const prisma = new PrismaClient();

async function main() {
  // Clear all data from all tables (order matters for foreign keys)
  await prisma.vote.deleteMany({});
  await prisma.voteCategory.deleteMany({});
  await prisma.heatLane.deleteMany({});
  await prisma.race.deleteMany({});
  const photos = await prisma.car.findMany({
    select: { photoKey: true, thumbKey: true },
  });
  const keys = photos.flatMap(photoKeys);
  const store = new PhotoStore();
  if (keys.length && !store.enabled) {
    console.warn(
      'BLOB_READ_WRITE_TOKEN is not set, so photos stay in Vercel Blob.',
    );
  }
  await prisma.car.deleteMany({});
  await store.delete(keys);
  await prisma.racer.deleteMany({});
  // Add more tables as needed
  console.log('All data cleared.');
}

void main().finally(() => prisma.$disconnect());

import { Car } from '@prisma/client';

/** A car as queries return it: without the photo (see PrismaService). */
export type CarRecord = Omit<Car, 'image' | 'photoKey' | 'thumbKey'>;

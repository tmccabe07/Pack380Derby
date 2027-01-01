import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

// Car photos are large, so no query returns them unless it asks with
// `omit: { image: false }` or selects the field (#111).
const OMIT = {
  car: { image: true, photoKey: true, thumbKey: true },
} as const;

@Injectable()
export class PrismaService
  extends PrismaClient<{ omit: typeof OMIT }>
  implements OnModuleInit
{
  constructor() {
    super({ omit: OMIT });
  }

  async onModuleInit() {
    await this.$connect();
  }
}

// Car photos are stored as base64 text, far too large to repeat in every list
// (#111). Responses carry a link to the photo instead. An <img> tag can't send
// the login password, so the link is signed and the photo route is public.
// See docs/decisions/0031-car-photo-links.md.
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { createHash, createHmac, scryptSync, timingSafeEqual } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';

export interface Photo {
  contentType: string;
  data: Buffer;
}

interface PhotoRow {
  id: number;
  /** Set when the stored value is a web address rather than the photo. */
  url: string | null;
  version: string;
}

// Only image types a browser can't run scripts from: the photo is served from
// the app's own address, so stored HTML or SVG must never come back as such.
const DATA_URI = /^data:(image\/(?:jpeg|png|gif|webp));base64,/;

/** The bytes of a stored photo: a data URI or bare base64, which is JPEG. */
export function decodePhoto(image: string): Photo | null {
  const match = DATA_URI.exec(image);
  if (!match && (image.startsWith('data:') || image.startsWith('http'))) {
    return null;
  }
  const data = Buffer.from(image.slice(match?.[0].length ?? 0), 'base64');
  return data.length ? { contentType: match?.[1] ?? 'image/jpeg', data } : null;
}

/** Changes whenever the photo does. Matches md5() in PostgreSQL. */
export function photoVersion(image: string): string {
  return createHash('md5').update(image).digest('hex');
}

@Injectable()
export class CarPhotoService {
  private readonly key: Buffer;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    // Made from secrets the server already has, so there's nothing new to set
    // up. Anyone holding a link can test guesses against it, so the password
    // alone isn't enough: the database address carries a long random password
    // when hosted, and scrypt makes each guess slow. Changing either one ends
    // every old link.
    const secrets = ['ORGANIZER_TOKEN', 'DATABASE_URL']
      .map((name) => config.get<string>(name) ?? '')
      .join('\n');
    this.key = scryptSync(secrets, 'car-photo-links', 32);
  }

  sign(carId: number, version: string): string {
    return createHmac('sha256', this.key)
      .update(`${carId}.${version}`)
      .digest('base64url');
  }

  private isSigned(carId: number, version: string, signature: string): boolean {
    const expected = Buffer.from(this.sign(carId, version));
    const presented = Buffer.from(signature);
    return (
      presented.length === expected.length &&
      timingSafeEqual(presented, expected)
    );
  }

  /** Photo links by car ID; a car without a photo isn't in the map. */
  async photoUrls(carIds: number[]): Promise<Map<number, string>> {
    if (carIds.length === 0) return new Map();
    // The database computes the version, so the photos never leave it here.
    const rows = await this.prisma.$queryRaw<PhotoRow[]>`
      SELECT "id",
             CASE WHEN "image" LIKE 'http%' THEN "image" END AS "url",
             md5("image") AS "version"
      FROM "Car"
      WHERE "id" IN (${Prisma.join(carIds)}) AND "image" <> ''`;
    return new Map(
      rows.map((r) => [
        r.id,
        r.url ??
          `/api/car/${r.id}/photo?v=${r.version}&sig=${this.sign(r.id, r.version)}`,
      ]),
    );
  }

  /** The cars with `photoUrl` added: a link, or null without a photo. */
  async withPhotoUrls<T extends { id: number }>(
    cars: T[],
  ): Promise<(T & { photoUrl: string | null })[]> {
    const urls = await this.photoUrls(cars.map((c) => c.id));
    return cars.map((c) => ({ ...c, photoUrl: urls.get(c.id) ?? null }));
  }

  async withPhotoUrl<T extends { id: number }>(car: T) {
    const [withUrl] = await this.withPhotoUrls([car]);
    return withUrl;
  }

  /**
   * The photo a signed link points to. Null if the signature is wrong, or the
   * car or the photo it was made for is gone.
   */
  async findPhoto(
    carId: number,
    version: string,
    signature: string,
  ): Promise<Photo | null> {
    if (!this.isSigned(carId, version, signature)) return null;
    const car = await this.prisma.car.findUnique({
      where: { id: carId },
      select: { image: true },
    });
    if (!car?.image || photoVersion(car.image) !== version) return null;
    return decodePhoto(car.image);
  }
}

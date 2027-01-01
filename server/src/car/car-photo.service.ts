// Car photos are far too large to repeat in every list
// (#111). Responses carry a link to the photo instead. An <img> tag can't send
// the login password, so the link is signed and the photo route is public.
// See docs/decisions/0031-car-photo-links.md.
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { createHash, createHmac, scryptSync, timingSafeEqual } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { decodePhoto, Photo } from '../photos/photo-data';
import { PhotoStore } from '../photos/photo-store';

interface PhotoRow {
  id: number;
  /** Set when the stored value is a web address rather than the photo. */
  url: string | null;
  version: string;
}

export interface PhotoLinks {
  photoUrl: string;
  /** A smaller copy for lists; the full photo when there isn't one. */
  thumbUrl: string;
}

/** Changes whenever the photo does. Matches md5() in PostgreSQL. */
export function photoVersion(stored: string): string {
  return createHash('md5').update(stored).digest('hex');
}

@Injectable()
export class CarPhotoService {
  private readonly key: Buffer;

  constructor(
    private readonly prisma: PrismaService,
    private readonly store: PhotoStore,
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
  async photoUrls(carIds: number[]): Promise<Map<number, PhotoLinks>> {
    if (carIds.length === 0) return new Map();
    // The database computes the version, so no photo leaves it here.
    const rows = await this.prisma.$queryRaw<PhotoRow[]>`
      SELECT "id",
             CASE WHEN "photoKey" IS NULL AND "image" LIKE 'http%'
                  THEN "image" END AS "url",
             md5(COALESCE("photoKey", "image")) AS "version"
      FROM "Car"
      WHERE "id" IN (${Prisma.join(carIds)})
        AND ("photoKey" IS NOT NULL OR "image" <> '')`;
    return new Map(rows.map((r) => [r.id, this.links(r)]));
  }

  private links({ id, url, version }: PhotoRow): PhotoLinks {
    if (url) return { photoUrl: url, thumbUrl: url };
    const photoUrl = `/api/car/${id}/photo?v=${version}&sig=${this.sign(id, version)}`;
    return { photoUrl, thumbUrl: `${photoUrl}&size=thumb` };
  }

  /** The cars with photo links added; both null without a photo. */
  async withPhotoUrls<T extends { id: number }>(
    cars: T[],
  ): Promise<(T & { photoUrl: string | null; thumbUrl: string | null })[]> {
    const urls = await this.photoUrls(cars.map((c) => c.id));
    return cars.map((c) => ({
      ...c,
      photoUrl: urls.get(c.id)?.photoUrl ?? null,
      thumbUrl: urls.get(c.id)?.thumbUrl ?? null,
    }));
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
    thumbnail = false,
  ): Promise<Photo | null> {
    if (!this.isSigned(carId, version, signature)) return null;
    const car = await this.prisma.car.findUnique({
      where: { id: carId },
      select: { image: true, photoKey: true, thumbKey: true },
    });
    const stored = car?.photoKey ?? car?.image;
    if (!car || !stored || photoVersion(stored) !== version) return null;
    if (!car.photoKey) return decodePhoto(stored);
    return this.store.get((thumbnail && car.thumbKey) || car.photoKey);
  }
}

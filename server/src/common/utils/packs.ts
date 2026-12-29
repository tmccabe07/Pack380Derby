import { PrismaService } from '../../prisma/prisma.service';

/**
 * The pack as it should be stored, or null when blank. "380", "Pack 380" and
 * "pack #380" are the same pack, so the filter and suggestions don't split it
 * (#103, docs/decisions/0028-multi-pack-events.md).
 */
export function normalizePack(pack: string | null | undefined): string | null {
  const text = (pack ?? '').trim().replace(/\s+/g, ' ');
  const number = /^(?:pack)?\s*#?\s*(\d+)$/i.exec(text)?.[1];
  return (number === undefined ? text : String(Number(number))) || null;
}

/**
 * Whether the event is multi-pack. Results and heats then carry each racer's
 * pack and leave out the den.
 */
export async function isMultiPack(
  prisma: Pick<PrismaService, 'competitionConfig'>,
): Promise<boolean> {
  const config = await prisma.competitionConfig.findUnique({
    where: { id: 1 },
    select: { multiPack: true },
  });
  return config?.multiPack ?? false;
}

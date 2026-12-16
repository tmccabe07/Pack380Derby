/**
 * Splits cars into the fewest heats that fit them, with cars spread as evenly
 * as possible (heat sizes differ by at most one). A heat with fewer cars than
 * lanes simply leaves some lanes empty; there are no placeholder cars (#86).
 *
 * Advancement is based on the total lane count while heats use only the usable
 * lanes (see decision 0002), so a round can have a few more cars than fit in
 * whole heats. For example, 6 finalists on 5 usable lanes become 3 + 3 rather
 * than 5 + 1, so no car races alone.
 *
 * Exported for unit testing.
 */
export function buildBalancedHeats<T>(cars: T[], lanesPerHeat: number): T[][] {
  const numHeats = Math.ceil(cars.length / lanesPerHeat);
  const baseSize = Math.floor(cars.length / numHeats);
  const largerHeats = cars.length % numHeats;
  const heats: T[][] = [];
  let carIndex = 0;

  for (let h = 0; h < numHeats; h++) {
    const size = baseSize + (h < largerHeats ? 1 : 0);
    heats.push(cars.slice(carIndex, carIndex + size));
    carIndex += size;
  }

  return heats;
}

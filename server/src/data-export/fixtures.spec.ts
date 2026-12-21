import * as fs from 'fs';
import * as path from 'path';

// Guards server/test/fixtures/: committed fixtures must not contain real
// names or photos. Generate fixtures with scripts/anonymize-export.ts.
const FIXTURES_DIR = path.resolve(__dirname, '../../test/fixtures');

function loadFixtures(prefix: string): Record<string, unknown>[] {
  return fs
    .readdirSync(FIXTURES_DIR)
    .filter((f) => f.toLowerCase().startsWith(prefix) && f.endsWith('.json'))
    .flatMap(
      (f) =>
        JSON.parse(
          fs.readFileSync(path.join(FIXTURES_DIR, f), 'utf-8'),
        ) as Record<string, unknown>[],
    );
}

describe('committed fixtures', () => {
  it('use generated racer names only', () => {
    const racers = loadFixtures('racer');
    expect(racers.length).toBeGreaterThan(0);
    for (const racer of racers) {
      expect(racer.name).toMatch(/^Racer \d+$/);
    }
  });

  it('use generated car names and contain no images', () => {
    const cars = loadFixtures('car');
    expect(cars.length).toBeGreaterThan(0);
    for (const car of cars) {
      expect(car.name).toMatch(/^Car \d+$/);
      expect(car.image ?? null).toBeNull();
    }
  });
});

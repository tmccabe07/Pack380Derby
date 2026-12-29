import { normalizePack } from './packs';

describe('normalizePack', () => {
  it.each(['380', 'Pack 380', 'pack #380', ' PACK380 ', '#380', '0380'])(
    'stores "%s" as 380',
    (text) => {
      expect(normalizePack(text)).toBe('380');
    },
  );

  it('keeps other names, with extra spaces removed', () => {
    expect(normalizePack('  Troop   of  Oz ')).toBe('Troop of Oz');
  });

  it('is null when blank or missing', () => {
    expect(normalizePack('   ')).toBeNull();
    expect(normalizePack(undefined)).toBeNull();
    expect(normalizePack(null)).toBeNull();
  });
});

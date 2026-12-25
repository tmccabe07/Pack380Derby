import { denListProblem, resolveCubDen } from './dens';

const dens = [
  { number: 1, rank: 'lion' },
  { number: 5, rank: 'wolf' },
];

describe('denListProblem', () => {
  it('accepts a list with one rank per den', () => {
    expect(denListProblem(dens)).toBeNull();
  });

  it.each([
    [[{ number: 0, rank: 'lion' }], 'whole numbers'],
    [[{ number: 1.5, rank: 'lion' }], 'whole numbers'],
    [[{ number: 1, rank: 'adult' }], 'needs a rank'],
    [[...dens, { number: 5, rank: 'bear' }], 'listed twice'],
  ])('rejects %j', (list, message) => {
    expect(denListProblem(list)).toContain(message);
  });
});

describe('resolveCubDen', () => {
  it('stores the den as its number', () => {
    expect(resolveCubDen(dens, 'Den 5', 'wolf')).toEqual({
      den: '5',
      rank: 'wolf',
    });
  });

  it('takes a blank rank from the den', () => {
    expect(resolveCubDen(dens, '1', '')).toEqual({ den: '1', rank: 'lion' });
  });

  it('requires a den', () => {
    expect(() => resolveCubDen(dens, ' ', 'wolf')).toThrow('Den is required');
    expect(() => resolveCubDen([], undefined, 'wolf')).toThrow(
      'Den is required',
    );
  });

  it('rejects an unknown den or a rank that contradicts it', () => {
    expect(() => resolveCubDen(dens, '9', 'wolf')).toThrow("isn't set up");
    expect(() => resolveCubDen(dens, '5', 'bear')).toThrow(
      'Den 5 is a wolf den, not bear.',
    );
  });

  it('accepts any den text until dens are set up', () => {
    expect(resolveCubDen([], 'Hawks', 'wolf')).toEqual({
      den: 'Hawks',
      rank: 'wolf',
    });
  });
});

import { toStoredResult } from './lane-result';

describe('toStoredResult', () => {
  it('stores 0 ("not run" from older clients) as null', () => {
    expect(toStoredResult(0)).toBeNull();
  });

  it('keeps null as null', () => {
    expect(toStoredResult(null)).toBeNull();
  });

  it('keeps a place unchanged', () => {
    expect(toStoredResult(1)).toBe(1);
    expect(toStoredResult(6)).toBe(6);
  });

  it('leaves undefined alone so partial updates keep the stored result', () => {
    expect(toStoredResult(undefined)).toBeUndefined();
  });
});

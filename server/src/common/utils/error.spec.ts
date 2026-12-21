import { errorMessage, errorStack } from './error';

describe('errorMessage', () => {
  it('returns the message of an Error', () => {
    expect(errorMessage(new Error('boom'))).toBe('boom');
  });

  it('converts a non-Error value to a string', () => {
    expect(errorMessage('boom')).toBe('boom');
    expect(errorMessage(undefined)).toBe('undefined');
  });
});

describe('errorStack', () => {
  it('returns the stack of an Error', () => {
    const error = new Error('boom');
    expect(errorStack(error)).toBe(error.stack);
  });

  it('returns undefined for a non-Error value', () => {
    expect(errorStack('boom')).toBeUndefined();
  });
});

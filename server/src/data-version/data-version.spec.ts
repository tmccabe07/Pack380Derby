import { CallHandler, ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of, throwError } from 'rxjs';
import {
  changesData,
  DataVersionInterceptor,
} from './data-version.interceptor';
import { DataVersionService } from './data-version.service';

const contextOf = (method: string, path: string) =>
  ({
    switchToHttp: () => ({ getRequest: () => ({ method, path }) }),
  }) as unknown as ExecutionContext;

describe('data version (#89)', () => {
  it('counts writes but not reads or ballots', () => {
    expect(changesData('GET', '/api/results')).toBe(false);
    expect(changesData('PUT', '/api/race/1/heat/0/results')).toBe(true);
    expect(changesData('DELETE', '/api/race/1')).toBe(true);
    expect(changesData('POST', '/api/voting')).toBe(false);
    expect(changesData('POST', '/api/voting/category')).toBe(true);
  });

  it('changes only once the write has finished, even if it failed', async () => {
    const version = new DataVersionService();
    const interceptor = new DataVersionInterceptor(version);
    const run = (method: string, handler: CallHandler) =>
      lastValueFrom(
        interceptor.intercept(contextOf(method, '/api/race'), handler),
      );
    const before = version.current();

    await run('GET', { handle: () => of(1) });
    expect(version.current()).toBe(before);

    const write$ = interceptor.intercept(contextOf('POST', '/api/race'), {
      handle: () => of(1),
    });
    expect(version.current()).toBe(before);
    await lastValueFrom(write$);
    const after = version.current();
    expect(after).not.toBe(before);

    await expect(
      run('POST', { handle: () => throwError(() => new Error('partway')) }),
    ).rejects.toThrow('partway');
    expect(version.current()).not.toBe(after);
  });
});

import { readdirSync } from 'fs';
import { join } from 'path';
import { Type } from '@nestjs/common';
import { PATH_METADATA } from '@nestjs/common/constants';
import { listRouteAccess, Role, tokensMatch } from './access';

/** Every controller class under src/, found by file name so new ones are included. */
function allControllers(): Type[] {
  const srcDir = join(__dirname, '..', '..');
  const files = readdirSync(srcDir, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.controller.ts'))
    .map((f) => join(srcDir, f));
  return files.flatMap((file) =>
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Object.values(require(file) as Record<string, unknown>).filter(
      (value): value is Type =>
        typeof value === 'function' &&
        Reflect.getMetadata(PATH_METADATA, value) !== undefined,
    ),
  );
}

const routes = listRouteAccess(allControllers());
const describeRoute = (r: { method: string; path: string }) =>
  `${r.method} ${r.path}`;

describe('route access', () => {
  it('finds the controllers', () => {
    // Sanity check that discovery works, so the checks below aren't vacuous.
    expect(routes.length).toBeGreaterThan(50);
    expect(routes.map(describeRoute)).toContain('POST /racer');
  });

  // If this fails because you added a route, decide whether participants
  // should really be able to call it. Most routes that change data are for
  // organizers only; see docs/decisions/0007-organizer-and-participant-access.md.
  it('only lets participants change data by casting a vote', () => {
    const participantWrites = routes
      .filter((r) => r.method !== 'GET' && r.role === Role.Participant)
      .map(describeRoute);
    expect(participantWrites).toEqual(['POST /voting']);
  });

  it('keeps vote totals and other people’s votes organizer only', () => {
    const participantVotingReads = routes
      .filter((r) => r.path.startsWith('/voting') && r.method === 'GET')
      .filter((r) => r.role === Role.Participant)
      .map(describeRoute)
      .sort();
    expect(participantVotingReads).toEqual([
      'GET /voting/category',
      'GET /voting/voter/:voterId',
      // Published People's Choice winners only, no counts (#189).
      'GET /voting/winners',
    ]);
  });
});

describe('admin routes', () => {
  it('are all organizer only, reads included, since they hold the whole event', () => {
    const admin = routes.filter((r) => r.path.startsWith('/admin'));
    expect(admin.map(describeRoute)).toContain('GET /admin/backup');
    expect(admin.filter((r) => r.role !== Role.Organizer)).toEqual([]);
  });
});

describe('tokensMatch', () => {
  it('matches only the identical token', () => {
    expect(tokensMatch('secret', 'secret')).toBe(true);
    expect(tokensMatch('secret', 'Secret')).toBe(false);
    expect(tokensMatch('secret', 'secret ')).toBe(false);
    expect(tokensMatch('', 'secret')).toBe(false);
  });
});

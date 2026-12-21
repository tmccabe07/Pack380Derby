import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from './auth.guard';
import { RequestWithRole, Role } from '../auth/access';

const PARTICIPANT = 'participant-secret';
const ORGANIZER = 'organizer-secret';

function makeGuard(
  env: Record<string, string | undefined> = {
    API_BEARER_TOKEN: PARTICIPANT,
    ORGANIZER_TOKEN: ORGANIZER,
  },
  metadata: Record<string, unknown> = {},
) {
  const config = { get: (key: string) => env[key] } as ConfigService;
  const reflector = {
    getAllAndOverride: (key: string) => metadata[key],
  } as unknown as Reflector;
  return new AuthGuard(config, reflector);
}

function contextFor(method: string, authorization?: string) {
  const request = {
    method,
    headers: authorization ? { authorization } : {},
  } as RequestWithRole;
  const context = {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  return { context, request };
}

describe('AuthGuard', () => {
  it('refuses to start without both tokens', () => {
    expect(() => makeGuard({ API_BEARER_TOKEN: PARTICIPANT })).toThrow(
      /must both be set/,
    );
    expect(() => makeGuard({ ORGANIZER_TOKEN: ORGANIZER })).toThrow(
      /must both be set/,
    );
  });

  it('refuses to start when both tokens are the same', () => {
    expect(() =>
      makeGuard({ API_BEARER_TOKEN: 'same', ORGANIZER_TOKEN: 'same' }),
    ).toThrow(/must differ/);
  });

  it.each([
    ['no header', undefined],
    ['wrong scheme', `Basic ${ORGANIZER}`],
    ['wrong token', 'Bearer nope'],
    ['empty token', 'Bearer '],
  ])('rejects %s with 401', (_, header) => {
    const { context } = contextFor('GET', header);
    expect(() => makeGuard().canActivate(context)).toThrow(
      UnauthorizedException,
    );
  });

  it('lets a participant read and records the role', () => {
    const { context, request } = contextFor('GET', `Bearer ${PARTICIPANT}`);
    expect(makeGuard().canActivate(context)).toBe(true);
    expect(request.role).toBe(Role.Participant);
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])(
    'rejects a participant %s with 403 by default',
    (method) => {
      const { context } = contextFor(method, `Bearer ${PARTICIPANT}`);
      expect(() => makeGuard().canActivate(context)).toThrow(
        ForbiddenException,
      );
    },
  );

  it.each(['GET', 'POST', 'DELETE'])('lets an organizer %s', (method) => {
    const { context, request } = contextFor(method, `Bearer ${ORGANIZER}`);
    expect(makeGuard().canActivate(context)).toBe(true);
    expect(request.role).toBe(Role.Organizer);
  });

  it('lets a participant call a route marked ParticipantAllowed', () => {
    const guard = makeGuard(undefined, { requiredRole: Role.Participant });
    const { context } = contextFor('POST', `Bearer ${PARTICIPANT}`);
    expect(guard.canActivate(context)).toBe(true);
  });

  it('rejects a participant read of a route marked OrganizerOnly', () => {
    const guard = makeGuard(undefined, { requiredRole: Role.Organizer });
    const { context } = contextFor('GET', `Bearer ${PARTICIPANT}`);
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('skips checks on public routes', () => {
    const guard = makeGuard(undefined, { isPublic: true });
    const { context } = contextFor('POST');
    expect(guard.canActivate(context)).toBe(true);
  });
});

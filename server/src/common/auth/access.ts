import { SetMetadata, Type } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { RequestMethod } from '@nestjs/common/enums/request-method.enum';
import { createHash, timingSafeEqual } from 'crypto';
import type { Request } from 'express';

/**
 * Who is calling the API. There are two shared passwords: one for organizers
 * and one for everyone else. See SETUP_AUTHENTICATION.md and
 * docs/decisions/0007-organizer-and-participant-access.md.
 */
export enum Role {
  Participant = 'participant',
  Organizer = 'organizer',
}

/** Request after the auth guard has worked out who is calling. */
export interface RequestWithRole extends Request {
  role?: Role;
}

export const REQUIRED_ROLE_KEY = 'requiredRole';

/**
 * Lets participants call a route that changes data. Without it, every route
 * that isn't a read (GET) is organizer only.
 */
export const ParticipantAllowed = () =>
  SetMetadata(REQUIRED_ROLE_KEY, Role.Participant);

/**
 * Restricts a read (GET) route to organizers. Without it, anyone with either
 * password can read.
 */
export const OrganizerOnly = () =>
  SetMetadata(REQUIRED_ROLE_KEY, Role.Organizer);

/**
 * The role a route needs: its decorator if it has one, otherwise participant
 * for reads and organizer for everything else. Defaulting by method means a
 * new route that changes data is organizer only unless someone opts it in.
 */
export function requiredRole(
  httpMethod: string,
  declared: Role | undefined,
): Role {
  if (declared) return declared;
  return ['GET', 'HEAD', 'OPTIONS'].includes(httpMethod.toUpperCase())
    ? Role.Participant
    : Role.Organizer;
}

/**
 * Compares a presented token with the expected one in constant time. Both are
 * hashed first so the comparison doesn't reveal the expected token's length.
 */
export function tokensMatch(presented: string, expected: string): boolean {
  const a = createHash('sha256').update(presented).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

export interface RouteAccess {
  method: string;
  /** Controller path and route path, without the global `api` prefix. */
  path: string;
  role: Role;
}

/**
 * Lists every route on the given controllers with the role it needs. Used by
 * tests to check that no route that changes data is open to participants by
 * accident.
 */
export function listRouteAccess(controllers: Type[]): RouteAccess[] {
  const routes: RouteAccess[] = [];
  for (const controller of controllers) {
    const base = (Reflect.getMetadata(PATH_METADATA, controller) ??
      '') as string;
    const classRole = Reflect.getMetadata(REQUIRED_ROLE_KEY, controller) as
      | Role
      | undefined;
    const proto = controller.prototype as Record<string, unknown>;
    for (const name of Object.getOwnPropertyNames(proto)) {
      const handler = proto[name];
      if (name === 'constructor' || typeof handler !== 'function') continue;
      const methodEnum = Reflect.getMetadata(METHOD_METADATA, handler) as
        | RequestMethod
        | undefined;
      if (methodEnum === undefined) continue;
      const method = RequestMethod[methodEnum];
      const routePath = (Reflect.getMetadata(PATH_METADATA, handler) ??
        '') as string;
      const handlerRole = Reflect.getMetadata(REQUIRED_ROLE_KEY, handler) as
        | Role
        | undefined;
      routes.push({
        method,
        path: '/' + [base, routePath].filter((p) => p && p !== '/').join('/'),
        role: requiredRole(method, handlerRole ?? classRole),
      });
    }
  }
  return routes;
}

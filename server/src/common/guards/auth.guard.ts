import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import {
  REQUIRED_ROLE_KEY,
  RequestWithRole,
  Role,
  requiredRole,
  tokensMatch,
} from '../auth/access';

/**
 * Checks the bearer token on every request and works out the caller's role.
 * API_BEARER_TOKEN is the participant password, ORGANIZER_TOKEN the organizer
 * password. Tokens are only read from the Authorization header, never from the
 * URL, so they don't end up in logs or browser history.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  private readonly participantToken: string;
  private readonly organizerToken: string;

  constructor(
    configService: ConfigService,
    private reflector: Reflector,
  ) {
    const participant = configService.get<string>('API_BEARER_TOKEN');
    const organizer = configService.get<string>('ORGANIZER_TOKEN');
    // Fail at startup rather than run with a missing or shared password.
    if (!participant || !organizer) {
      throw new Error('API_BEARER_TOKEN and ORGANIZER_TOKEN must both be set.');
    }
    if (participant === organizer) {
      throw new Error('API_BEARER_TOKEN and ORGANIZER_TOKEN must differ.');
    }
    this.participantToken = participant;
    this.organizerToken = organizer;
  }

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithRole>();
    const role = this.roleFor(request.headers['authorization']);

    const declared = this.reflector.getAllAndOverride<Role | undefined>(
      REQUIRED_ROLE_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (
      requiredRole(request.method, declared) === Role.Organizer &&
      role !== Role.Organizer
    ) {
      throw new ForbiddenException('Organizer access required');
    }

    request.role = role;
    return true;
  }

  private roleFor(authHeader: string | undefined): Role {
    if (!authHeader) {
      throw new UnauthorizedException('Missing authorization header');
    }
    const [type, token] = authHeader.split(' ');
    if (type !== 'Bearer') {
      throw new UnauthorizedException('Invalid authorization type');
    }
    if (token) {
      // Check both so the time taken doesn't depend on which one matched.
      const isOrganizer = tokensMatch(token, this.organizerToken);
      const isParticipant = tokensMatch(token, this.participantToken);
      if (isOrganizer) return Role.Organizer;
      if (isParticipant) return Role.Participant;
    }
    throw new UnauthorizedException('Invalid bearer token');
  }
}

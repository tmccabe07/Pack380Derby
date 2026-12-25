import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { finalize, Observable } from 'rxjs';
import { DataVersionService } from './data-version.service';

/**
 * Whether a request may change what the screens show. Casting a vote doesn't:
 * no auto-refreshing screen shows votes, and a vote every few seconds would
 * make every phone reload.
 */
export function changesData(method: string, path: string): boolean {
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return false;
  return !(method === 'POST' && /\/voting\/?$/.test(path));
}

/** Bumps the data version after any request that may have written something. */
@Injectable()
export class DataVersionInterceptor implements NestInterceptor {
  constructor(private readonly version: DataVersionService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context
      .switchToHttp()
      .getRequest<{ method: string; path: string }>();
    if (!changesData(request.method, request.path)) return next.handle();
    // Also after an error: an import can fail partway, having written rows.
    return next.handle().pipe(finalize(() => this.version.bump()));
  }
}

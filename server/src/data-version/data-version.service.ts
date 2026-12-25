import { Injectable } from '@nestjs/common';

/**
 * A stamp that changes whenever data may have changed, so screens can ask one
 * cheap question instead of reloading their tables on a timer (#89). Kept in
 * memory: the start time makes it change after a restart too.
 */
@Injectable()
export class DataVersionService {
  private readonly startedAt = Date.now();
  private changes = 0;

  bump(): void {
    this.changes += 1;
  }

  current(): string {
    return `${this.startedAt}-${this.changes}`;
  }
}

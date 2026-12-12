import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiService } from './api.service';

interface StatsSnapshot {
  online_count: number;
  waiting_count: number;
}

const HANDLE_STORAGE_KEY = 'peerstream_handle';

/**
 * Shared reactive state for live online counts and the user's @handle across routes.
 */
@Injectable({
  providedIn: 'root',
})
export class PresenceStateService {
  private readonly api = inject(ApiService, { optional: true });
  private readonly destroyRef = inject(DestroyRef);

  readonly onlineCount = signal(0);
  readonly waitingCount = signal(0);
  readonly handle = signal(this.readInitialHandle());

  setCounts(online: number, waiting: number): void {
    this.onlineCount.set(online);
    this.waitingCount.set(waiting);
  }

  setHandle(nextHandle: string): void {
    const cleaned = nextHandle.slice(0, 20);
    this.handle.set(cleaned);
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(HANDLE_STORAGE_KEY, cleaned);
      }
    } catch {
      // Ignore storage access restrictions.
    }
  }

  refreshStats(): void {
    if (!this.api) {
      return;
    }
    this.api
      .get<StatsSnapshot>('/stats')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (stats) => this.setCounts(stats.online_count, stats.waiting_count),
        error: () => undefined,
      });
  }

  private readInitialHandle(): string {
    try {
      if (typeof sessionStorage !== 'undefined') {
        return sessionStorage.getItem(HANDLE_STORAGE_KEY) || 'you';
      }
    } catch {
      // Ignore storage access restrictions.
    }
    return 'you';
  }
}

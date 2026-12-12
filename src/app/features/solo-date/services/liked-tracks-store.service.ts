import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { MusicTrack } from '../models/solo-date.models';

interface StoredLikedTrack extends MusicTrack {
  liked_at: number;
}

const DB_NAME = 'after_hours_db';
const DB_VERSION = 1;
const STORE_NAME = 'liked_tracks';

/**
 * Browser-persistent store for liked After Hours songs backed by IndexedDB.
 */
@Injectable({
  providedIn: 'root',
})
export class LikedTracksStoreService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  readonly likedTracks = signal<MusicTrack[]>([]);
  readonly likedIds = computed(() => new Set(this.likedTracks().map((t) => t.video_id)));

  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private dbInstance: IDBDatabase | null = null;
  private loaded = false;
  private readonly pendingMutations = new Set<string>();

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.dbInstance?.close();
      this.dbInstance = null;
    });
  }

  isLiked(videoId: string): boolean {
    return this.likedIds().has(videoId);
  }

  async loadAll(): Promise<void> {
    if (this.loaded) {
      return;
    }
    this.loaded = true;

    const db = await this.openDb();
    if (!db) {
      return;
    }

    const stored = await this.readAllFromDb(db);
    stored.sort((a, b) => b.liked_at - a.liked_at);

    this.likedTracks.update((current) => {
      const merged = new Map<string, MusicTrack>();
      for (const item of current) {
        merged.set(item.video_id, item);
      }
      for (const record of stored) {
        if (this.pendingMutations.has(record.video_id)) {
          continue;
        }
        if (!merged.has(record.video_id)) {
          const { liked_at: _likedAt, ...track } = record;
          merged.set(record.video_id, track);
        }
      }
      return Array.from(merged.values());
    });
  }

  async toggleLike(track: MusicTrack): Promise<boolean> {
    const id = track.video_id;
    if (!id) {
      return false;
    }

    this.pendingMutations.add(id);
    const currentlyLiked = this.isLiked(id);
    const nextLiked = !currentlyLiked;

    if (nextLiked) {
      this.likedTracks.update((list) => [track, ...list.filter((item) => item.video_id !== id)]);
    } else {
      this.likedTracks.update((list) => list.filter((item) => item.video_id !== id));
    }

    const db = await this.openDb();
    if (db) {
      if (nextLiked) {
        await this.putTrack(db, { ...track, liked_at: Date.now() });
      } else {
        await this.deleteTrack(db, id);
      }
    }

    return nextLiked;
  }

  private openDb(): Promise<IDBDatabase | null> {
    if (!isPlatformBrowser(this.platformId) || typeof indexedDB === 'undefined') {
      return Promise.resolve(null);
    }
    if (this.dbPromise) {
      return this.dbPromise;
    }

    this.dbPromise = new Promise((resolve) => {
      try {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'video_id' });
          }
        };
        request.onsuccess = () => {
          this.dbInstance = request.result;
          resolve(request.result);
        };
        request.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return this.dbPromise;
  }

  private readAllFromDb(db: IDBDatabase): Promise<StoredLikedTrack[]> {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => resolve((req.result as StoredLikedTrack[] | undefined) ?? []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  private putTrack(db: IDBDatabase, record: StoredLikedTrack): Promise<void> {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  private deleteTrack(db: IDBDatabase, videoId: string): Promise<void> {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(videoId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}

import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { MusicTrack, UserPlaylist } from '../models/solo-date.models';

const DB_NAME = 'after_hours_playlists_db';
const DB_VERSION = 1;
const STORE_NAME = 'playlists';

/**
 * Browser-persistent store for user-created After Hours playlists backed by IndexedDB.
 */
@Injectable({
  providedIn: 'root',
})
export class PlaylistsStoreService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  readonly playlists = signal<UserPlaylist[]>([]);
  readonly savedTrackIds = computed(() => {
    const ids = new Set<string>();
    for (const pl of this.playlists()) {
      for (const track of pl.tracks) {
        ids.add(track.video_id);
      }
    }
    return ids;
  });

  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private dbInstance: IDBDatabase | null = null;
  private loaded = false;
  private readonly pendingIds = new Set<string>();

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.dbInstance?.close();
      this.dbInstance = null;
    });
  }

  isTrackSavedAnywhere(videoId: string): boolean {
    return this.savedTrackIds().has(videoId);
  }

  isTrackInPlaylist(playlistId: string, videoId: string): boolean {
    const target = this.playlists().find((pl) => pl.id === playlistId);
    return target ? target.tracks.some((t) => t.video_id === videoId) : false;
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
    stored.sort((a, b) => b.updated_at - a.updated_at);

    this.playlists.update((current) => {
      const merged = new Map<string, UserPlaylist>();
      for (const item of current) {
        merged.set(item.id, item);
      }
      for (const record of stored) {
        if (this.pendingIds.has(record.id) || merged.has(record.id)) {
          continue;
        }
        merged.set(record.id, record);
      }
      return Array.from(merged.values()).sort((a, b) => b.updated_at - a.updated_at);
    });
  }

  async createPlaylist(
    rawName: string,
    emoji = '🎧',
    initialTrack?: MusicTrack | null
  ): Promise<UserPlaylist | null> {
    const name = rawName.trim().slice(0, 40);
    if (!name) {
      return null;
    }

    const now = Date.now();
    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `pl-${crypto.randomUUID()}`
        : `pl-${now}-${Math.random().toString(36).slice(2, 8)}`;

    const playlist: UserPlaylist = {
      id,
      name,
      emoji: emoji.trim() || '🎧',
      tracks: initialTrack ? [initialTrack] : [],
      created_at: now,
      updated_at: now,
    };

    this.pendingIds.add(id);
    this.playlists.update((list) => [playlist, ...list]);

    const db = await this.openDb();
    if (db) {
      await this.putPlaylist(db, playlist);
    }

    return playlist;
  }

  async toggleTrackInPlaylist(playlistId: string, track: MusicTrack): Promise<boolean> {
    if (!track.video_id) {
      return false;
    }
    let added = false;
    let updatedRecord: UserPlaylist | null = null;
    const now = Date.now();

    this.pendingIds.add(playlistId);
    this.playlists.update((list) =>
      list.map((pl) => {
        if (pl.id !== playlistId) {
          return pl;
        }
        const exists = pl.tracks.some((t) => t.video_id === track.video_id);
        added = !exists;
        const nextTracks = exists
          ? pl.tracks.filter((t) => t.video_id !== track.video_id)
          : [track, ...pl.tracks];
        updatedRecord = {
          ...pl,
          tracks: nextTracks,
          updated_at: now,
        };
        return updatedRecord;
      })
    );

    if (updatedRecord) {
      const db = await this.openDb();
      if (db) {
        await this.putPlaylist(db, updatedRecord);
      }
    }

    return added;
  }

  async removeTrackFromPlaylist(playlistId: string, videoId: string): Promise<void> {
    if (!videoId) {
      return;
    }
    let updatedRecord: UserPlaylist | null = null;
    const now = Date.now();

    this.pendingIds.add(playlistId);
    this.playlists.update((list) =>
      list.map((pl) => {
        if (pl.id !== playlistId) {
          return pl;
        }
        if (!pl.tracks.some((t) => t.video_id === videoId)) {
          return pl;
        }
        updatedRecord = {
          ...pl,
          tracks: pl.tracks.filter((t) => t.video_id !== videoId),
          updated_at: now,
        };
        return updatedRecord;
      })
    );

    if (updatedRecord) {
      const db = await this.openDb();
      if (db) {
        await this.putPlaylist(db, updatedRecord);
      }
    }
  }

  async deletePlaylist(playlistId: string): Promise<void> {
    this.pendingIds.add(playlistId);
    this.playlists.update((list) => list.filter((pl) => pl.id !== playlistId));

    const db = await this.openDb();
    if (db) {
      await this.deletePlaylistRecord(db, playlistId);
    }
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
            db.createObjectStore(STORE_NAME, { keyPath: 'id' });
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

  private readAllFromDb(db: IDBDatabase): Promise<UserPlaylist[]> {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => resolve((req.result as UserPlaylist[] | undefined) ?? []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  private putPlaylist(db: IDBDatabase, record: UserPlaylist): Promise<void> {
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

  private deletePlaylistRecord(db: IDBDatabase, playlistId: string): Promise<void> {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(playlistId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}

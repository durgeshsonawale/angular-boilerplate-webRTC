import { TestBed } from '@angular/core/testing';
import { MusicTrack } from '../models/solo-date.models';
import { PlaylistsStoreService } from './playlists-store.service';

describe('PlaylistsStoreService', () => {
  const trackA: MusicTrack = {
    video_id: 'pl-track-1',
    title: 'Neon Reverie',
    artist: 'Midnight Pulse',
    genre: 'synthwave',
    mood: 'night',
    duration_seconds: 192,
    duration_label: '03:12',
    bpm: 92,
    emoji: '🎧',
  };

  const trackB: MusicTrack = {
    video_id: 'pl-track-2',
    title: 'Soft Drizzle',
    artist: 'Haze Notes',
    genre: 'lo-fi',
    mood: 'rain',
    duration_seconds: 168,
    duration_label: '02:48',
    bpm: 78,
    emoji: '🌧️',
  };

  afterEach(async () => {
    const store = TestBed.inject(PlaylistsStoreService);
    const snapshot = [...store.playlists()];
    for (const pl of snapshot) {
      await store.deletePlaylist(pl.id);
    }
  });

  it('should create playlists, toggle tracks, persist to IndexedDB, and delete playlists', async () => {
    const store1 = TestBed.inject(PlaylistsStoreService);
    await store1.loadAll();

    const created = await store1.createPlaylist('2AM Drive', '🌙', trackA);
    expect(created).toBeTruthy();
    expect(created?.name).toBe('2AM Drive');
    expect(created?.tracks.length).toBe(1);
    expect(store1.isTrackSavedAnywhere(trackA.video_id)).toBeTrue();

    if (created) {
      const addedB = await store1.toggleTrackInPlaylist(created.id, trackB);
      expect(addedB).toBeTrue();
      expect(store1.isTrackInPlaylist(created.id, trackB.video_id)).toBeTrue();
    }

    // Recreate injector to verify persistence in IndexedDB
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const store2 = TestBed.inject(PlaylistsStoreService);
    await store2.loadAll();

    const reloaded = store2.playlists().find((p) => p.id === created?.id);
    expect(reloaded).toBeTruthy();
    expect(reloaded?.tracks.length).toBe(2);

    if (reloaded) {
      await store2.removeTrackFromPlaylist(reloaded.id, trackA.video_id);
      expect(store2.isTrackInPlaylist(reloaded.id, trackA.video_id)).toBeFalse();

      await store2.deletePlaylist(reloaded.id);
      expect(store2.playlists().some((p) => p.id === reloaded.id)).toBeFalse();
    }
  });
});

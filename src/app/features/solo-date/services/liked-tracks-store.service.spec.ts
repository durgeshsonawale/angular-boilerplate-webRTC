import { TestBed } from '@angular/core/testing';
import { MusicTrack } from '../models/solo-date.models';
import { LikedTracksStoreService } from './liked-tracks-store.service';

describe('LikedTracksStoreService', () => {
  const sampleTrack: MusicTrack = {
    video_id: 'like-test-1',
    title: 'Velvet Rain',
    artist: 'Luna Drift',
    genre: 'lo-fi',
    mood: 'night',
    duration_seconds: 185,
    duration_label: '03:05',
    bpm: 84,
    emoji: '🌙',
  };

  afterEach(async () => {
    const store = TestBed.inject(LikedTracksStoreService);
    if (store.isLiked(sampleTrack.video_id)) {
      await store.toggleLike(sampleTrack);
    }
  });

  it('should persist liked tracks in IndexedDB and reload them', async () => {
    const store1 = TestBed.inject(LikedTracksStoreService);
    await store1.loadAll();

    const liked = await store1.toggleLike(sampleTrack);
    expect(liked).toBeTrue();
    expect(store1.isLiked(sampleTrack.video_id)).toBeTrue();

    // Re-create injector to verify IndexedDB persistence across sessions
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const store2 = TestBed.inject(LikedTracksStoreService);
    await store2.loadAll();

    expect(store2.isLiked(sampleTrack.video_id)).toBeTrue();
    expect(store2.likedTracks().some((t) => t.video_id === sampleTrack.video_id)).toBeTrue();

    const unliked = await store2.toggleLike(sampleTrack);
    expect(unliked).toBeFalse();
    expect(store2.isLiked(sampleTrack.video_id)).toBeFalse();
  });
});

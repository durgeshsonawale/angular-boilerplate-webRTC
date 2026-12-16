import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { computed, signal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { of } from 'rxjs';
import { MusicTrack, UserPlaylist } from './models/solo-date.models';
import { LikedTracksStoreService } from './services/liked-tracks-store.service';
import { MusicApiService } from './services/music-api.service';
import { PlaylistsStoreService } from './services/playlists-store.service';
import { SoloJamService } from './services/solo-jam.service';
import { SoloPlayerService } from './services/solo-player.service';
import { SoloDateComponent } from './solo-date.component';

describe('SoloDateComponent', () => {
  let mockMusicApi: {
    getMoods: jasmine.Spy;
    getTracks: jasmine.Spy;
    pingListener: jasmine.Spy;
    createJam: jasmine.Spy;
    getJam: jasmine.Spy;
  };
  let fixture: ComponentFixture<SoloDateComponent>;

  beforeEach(async () => {
    mockMusicApi = {
      getMoods: jasmine.createSpy('getMoods').and.returnValue(
        of({
          moods: [
            {
              id: 'night',
              label: 'late night',
              bpm_label: '84 BPM',
              accent_a: '#a855f7',
              accent_b: '#38f9d7',
              default_query: 'late night chill',
            },
            {
              id: 'rain',
              label: 'rainy heart',
              bpm_label: '70 BPM',
              accent_a: '#ff2e63',
              accent_b: '#64dfdf',
              default_query: 'rainy r&b lofi',
            },
          ],
          genres: ['all', 'lo-fi', 'synthwave'],
        })
      ),
      getTracks: jasmine.createSpy('getTracks').and.returnValue(
        of({
          mood: 'night',
          genre: 'all',
          query: 'late night chill',
          source: 'ytmusicapi',
          tracks: [
            {
              video_id: 'abc123',
              title: 'Midnight Drift',
              artist: 'Velvet Wave',
              genre: 'synthwave',
              mood: 'night',
              duration_seconds: 198,
              duration_label: '03:18',
              thumbnail_url: 'https://img.example/cover.jpg',
              bpm: 84,
              emoji: '🌙',
            },
            {
              video_id: 'xyz789',
              title: 'Solar Echoes',
              artist: 'Neon Mirage',
              genre: 'ambient',
              mood: 'night',
              duration_seconds: 210,
              duration_label: '03:30',
              thumbnail_url: null,
              bpm: 80,
              emoji: '✨',
            },
          ],
        })
      ),
      pingListener: jasmine.createSpy('pingListener').and.returnValue(of({ active_listeners: 3 })),
      createJam: jasmine.createSpy('createJam').and.returnValue(
        of({
          code: 'MOON-42',
          participant_count: 0,
          max_participants: 2,
          peers: [],
          playback: {
            track: null,
            mood: 'night',
            playing: false,
            position_seconds: 0,
            playback_rate: 1,
            updated_at: 0,
          },
        })
      ),
      getJam: jasmine.createSpy('getJam').and.returnValue(
        of({
          code: 'MOON-42',
          participant_count: 1,
          max_participants: 2,
          peers: [
            {
              peer_id: 'peer-host',
              name: 'Aria',
              initials: 'AR',
              host: true,
              mic_on: false,
              speaking: false,
            },
          ],
          playback: {
            track: {
              video_id: 'xyz789',
              title: 'Solar Echoes',
              artist: 'Neon Mirage',
              genre: 'ambient',
              mood: 'night',
              duration_seconds: 210,
              duration_label: '03:30',
              thumbnail_url: null,
              bpm: 80,
              emoji: '✨',
            },
            mood: 'night',
            playing: true,
            position_seconds: 45,
            playback_rate: 1,
            updated_at: Date.now() / 1000,
          },
        })
      ),
    };

    const likedTracks = signal<MusicTrack[]>([]);
    const likedIds = computed(() => new Set<string>(likedTracks().map((t) => t.video_id)));
    const mockLikedStore = {
      likedTracks,
      likedIds,
      loadAll: jasmine.createSpy('loadAll').and.resolveTo(),
      isLiked: (id: string) => likedIds().has(id),
      toggleLike: async (track: MusicTrack): Promise<boolean> => {
        const exists = likedIds().has(track.video_id);
        likedTracks.update((list) =>
          exists ? list.filter((t) => t.video_id !== track.video_id) : [track, ...list]
        );
        return !exists;
      },
    };

    const playlists = signal<UserPlaylist[]>([]);
    const savedTrackIds = computed(() => {
      const ids = new Set<string>();
      for (const pl of playlists()) {
        for (const t of pl.tracks) {
          ids.add(t.video_id);
        }
      }
      return ids;
    });
    const mockPlaylistsStore = {
      playlists,
      savedTrackIds,
      loadAll: jasmine.createSpy('loadAll').and.resolveTo(),
      isTrackSavedAnywhere: (id: string) => savedTrackIds().has(id),
      isTrackInPlaylist: (plId: string, id: string) =>
        playlists().some((pl) => pl.id === plId && pl.tracks.some((t) => t.video_id === id)),
      createPlaylist: async (
        name: string,
        emoji = '🌙',
        initialTrack?: MusicTrack | null
      ): Promise<UserPlaylist> => {
        const created: UserPlaylist = {
          id: `pl-test-${playlists().length + 1}`,
          name: name.trim(),
          emoji,
          tracks: initialTrack ? [initialTrack] : [],
          created_at: Date.now(),
          updated_at: Date.now(),
        };
        playlists.update((list) => [created, ...list]);
        return created;
      },
      toggleTrackInPlaylist: async (plId: string, track: MusicTrack): Promise<boolean> => {
        let added = false;
        playlists.update((list) =>
          list.map((pl) => {
            if (pl.id !== plId) {
              return pl;
            }
            const exists = pl.tracks.some((t) => t.video_id === track.video_id);
            added = !exists;
            return {
              ...pl,
              tracks: exists
                ? pl.tracks.filter((t) => t.video_id !== track.video_id)
                : [track, ...pl.tracks],
              updated_at: Date.now(),
            };
          })
        );
        return added;
      },
      removeTrackFromPlaylist: async (plId: string, videoId: string): Promise<void> => {
        playlists.update((list) =>
          list.map((pl) =>
            pl.id === plId
              ? { ...pl, tracks: pl.tracks.filter((t) => t.video_id !== videoId) }
              : pl
          )
        );
      },
      deletePlaylist: async (plId: string): Promise<void> => {
        playlists.update((list) => list.filter((pl) => pl.id !== plId));
      },
    };

    await TestBed.configureTestingModule({
      imports: [SoloDateComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MusicApiService, useValue: mockMusicApi },
        { provide: LikedTracksStoreService, useValue: mockLikedStore },
        { provide: PlaylistsStoreService, useValue: mockPlaylistsStore },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SoloDateComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    TestBed.inject(SoloJamService).closeDuo();
    fixture?.destroy();
  });

  it('should load ytmusicapi tracks, mood orbs, and genre chips', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(mockMusicApi.getMoods).toHaveBeenCalled();
    expect(mockMusicApi.getTracks).toHaveBeenCalledWith('night', 'all', '');
    expect(el.querySelectorAll('.mood-orb').length).toBe(2);
    expect(el.querySelectorAll('.genre-chip:not(.genre-chip--new)').length).toBe(4);
    expect(el.querySelector('.genre-chip--new')).toBeTruthy();
    expect(el.querySelector('.solo-float-meta h2')?.textContent).toContain('Midnight Drift');
  });

  it('should query ytmusicapi backend when selecting a genre or submitting search', () => {
    const el = fixture.nativeElement as HTMLElement;
    const chips = Array.from(el.querySelectorAll<HTMLButtonElement>('.genre-chip'));
    const synthChip = chips.find((btn) => btn.textContent?.trim() === 'synthwave');
    expect(synthChip).toBeTruthy();
    synthChip?.click();
    fixture.detectChanges();

    expect(mockMusicApi.getTracks).toHaveBeenCalledWith('night', 'synthwave', '');

    const input = el.querySelector<HTMLInputElement>('.solo-search-form input');
    expect(input).toBeTruthy();
    if (input) {
      input.value = 'starlight';
      input.dispatchEvent(new Event('input'));
    }
    const form = el.querySelector<HTMLFormElement>('.solo-search-form');
    form?.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(mockMusicApi.getTracks).toHaveBeenCalledWith('night', 'synthwave', 'starlight');
  });

  it('should filter tracks immediately on typing and auto-fetch after debounce without clicking search', fakeAsync(() => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.track-row').length).toBe(2);

    const input = el.querySelector<HTMLInputElement>('.solo-search-form input');
    expect(input).toBeTruthy();
    if (input) {
      input.value = 'solar';
      input.dispatchEvent(new Event('input'));
    }
    fixture.detectChanges();

    const filteredTitles = Array.from(el.querySelectorAll('.track-row__title')).map((n) =>
      n.textContent?.trim()
    );
    expect(filteredTitles).toEqual(['Solar Echoes']);

    tick(320);
    fixture.detectChanges();
    expect(mockMusicApi.getTracks).toHaveBeenCalledWith('night', 'all', 'solar');
  }));

  it('should freeze progress bar when YouTube player buffers and sync to getCurrentTime when playing', () => {
    const player = TestBed.inject(SoloPlayerService) as unknown as {
      ytPlayer: {
        getPlayerState: () => number;
        getCurrentTime: () => number;
        getDuration: () => number;
        loadVideoById: jasmine.Spy;
        playVideo: jasmine.Spy;
        pauseVideo: jasmine.Spy;
        seekTo: jasmine.Spy;
        setPlaybackRate: jasmine.Spy;
        destroy: jasmine.Spy;
      };
      ytReady: boolean;
      ytEmbedFailed: boolean;
      isPlaying: { set: (val: boolean) => void };
      isBuffering: () => boolean;
      elapsedSeconds: () => number;
      effectiveDurationSeconds: () => number;
      syncFromYtPlayer: () => void;
    };

    let playerState = 3; // BUFFERING
    let currentTime = 42;
    player.ytReady = true;
    player.ytEmbedFailed = false;
    player.ytPlayer = {
      getPlayerState: () => playerState,
      getCurrentTime: () => currentTime,
      getDuration: () => 245,
      loadVideoById: jasmine.createSpy('loadVideoById'),
      playVideo: jasmine.createSpy('playVideo'),
      pauseVideo: jasmine.createSpy('pauseVideo'),
      seekTo: jasmine.createSpy('seekTo'),
      setPlaybackRate: jasmine.createSpy('setPlaybackRate'),
      destroy: jasmine.createSpy('destroy'),
    };
    player.isPlaying.set(true);

    player.syncFromYtPlayer();
    expect(player.isBuffering()).toBeTrue();
    expect(player.elapsedSeconds()).toBe(0);
    expect(player.effectiveDurationSeconds()).toBe(245);

    playerState = 1; // PLAYING
    currentTime = 43.5;
    player.syncFromYtPlayer();
    expect(player.isBuffering()).toBeFalse();
    expect(player.elapsedSeconds()).toBe(43.5);

    playerState = 2; // PAUSED
    currentTime = 43.5;
    player.syncFromYtPlayer();
    expect(player.isBuffering()).toBeFalse();
    expect(player.elapsedSeconds()).toBe(43.5);
  });

  it('should keep music playing when leaving the Solo Date tab', () => {
    const player = TestBed.inject(SoloPlayerService) as unknown as {
      ytPlayer: {
        getPlayerState: () => number;
        getCurrentTime: () => number;
        getDuration: () => number;
        loadVideoById: jasmine.Spy;
        playVideo: jasmine.Spy;
        pauseVideo: jasmine.Spy;
        seekTo: jasmine.Spy;
        setPlaybackRate: jasmine.Spy;
        destroy: jasmine.Spy;
      };
      ytReady: boolean;
      ytEmbedFailed: boolean;
      isPlaying: () => boolean;
      currentTrack: () => { video_id: string };
    };
    const fakePlayer = {
      getPlayerState: () => 1,
      getCurrentTime: () => 18,
      getDuration: () => 198,
      loadVideoById: jasmine.createSpy('loadVideoById'),
      playVideo: jasmine.createSpy('playVideo'),
      pauseVideo: jasmine.createSpy('pauseVideo'),
      seekTo: jasmine.createSpy('seekTo'),
      setPlaybackRate: jasmine.createSpy('setPlaybackRate'),
      destroy: jasmine.createSpy('destroy'),
    };
    player.ytReady = true;
    player.ytEmbedFailed = false;
    player.ytPlayer = fakePlayer;

    const el = fixture.nativeElement as HTMLElement;
    const componentPlayer = (fixture.componentInstance as unknown as { player: SoloPlayerService }).player;
    expect(componentPlayer).toBe(player as unknown as SoloPlayerService);
    expect(mockMusicApi.getTracks).toHaveBeenCalled();
    const playBtn = el.querySelector<HTMLButtonElement>('.solo-play-btns .dock-btn--lime');
    expect(playBtn).toBeTruthy();
    expect(player.currentTrack().video_id).toBe('abc123');
    playBtn?.click();
    fixture.detectChanges();
    expect(player.isPlaying()).toBeTrue();

    // Simulate navigating to another tab (destroys SoloDateComponent)
    fixture.destroy();

    expect(player.isPlaying()).toBeTrue();
    expect(player.currentTrack().video_id).toBe('abc123');
    expect(fakePlayer.pauseVideo).not.toHaveBeenCalled();
    expect(fakePlayer.destroy).not.toHaveBeenCalled();
  });

  it('should replay the same track when loop is enabled and track ends', () => {
    const player = TestBed.inject(SoloPlayerService) as unknown as {
      ytPlayer: {
        getPlayerState: () => number;
        getCurrentTime: () => number;
        getDuration: () => number;
        loadVideoById: jasmine.Spy;
        playVideo: jasmine.Spy;
        pauseVideo: jasmine.Spy;
        seekTo: jasmine.Spy;
        setPlaybackRate: jasmine.Spy;
        destroy: jasmine.Spy;
      };
      ytReady: boolean;
      ytEmbedFailed: boolean;
      isPlaying: { set: (val: boolean) => void };
      isLoopOn: () => boolean;
      currentTrack: () => { video_id: string };
      syncFromYtPlayer: () => void;
    };

    const fakePlayer = {
      getPlayerState: () => 0, // ENDED
      getCurrentTime: () => 198,
      getDuration: () => 198,
      loadVideoById: jasmine.createSpy('loadVideoById'),
      playVideo: jasmine.createSpy('playVideo'),
      pauseVideo: jasmine.createSpy('pauseVideo'),
      seekTo: jasmine.createSpy('seekTo'),
      setPlaybackRate: jasmine.createSpy('setPlaybackRate'),
      destroy: jasmine.createSpy('destroy'),
    };
    player.ytReady = true;
    player.ytEmbedFailed = false;
    player.ytPlayer = fakePlayer;
    player.isPlaying.set(true);

    const el = fixture.nativeElement as HTMLElement;
    const loopBtn = Array.from(el.querySelectorAll<HTMLButtonElement>('.fx-pill')).find((b) =>
      b.textContent?.includes('loop')
    );
    expect(loopBtn).toBeTruthy();
    loopBtn?.click();
    fixture.detectChanges();
    expect(player.isLoopOn()).toBeTrue();

    player.syncFromYtPlayer();

    expect(player.currentTrack().video_id).toBe('abc123');
    expect(fakePlayer.seekTo).toHaveBeenCalledWith(0, true);
    expect(fakePlayer.playVideo).toHaveBeenCalled();
    expect(fakePlayer.loadVideoById).not.toHaveBeenCalled();
  });

  it('should toggle liked tracks with the heart icon and filter via liked chip', () => {
    const el = fixture.nativeElement as HTMLElement;
    const rowLikeButtons = el.querySelectorAll<HTMLButtonElement>('.track-row__like');
    expect(rowLikeButtons.length).toBe(2);

    rowLikeButtons[1].click();
    fixture.detectChanges();

    expect(rowLikeButtons[1].classList.contains('is-liked')).toBeTrue();
    const likedChip = el.querySelector<HTMLButtonElement>('.genre-chip--liked');
    expect(likedChip?.textContent).toContain('liked (1)');

    const callsBefore = mockMusicApi.getTracks.calls.count();
    likedChip?.click();
    fixture.detectChanges();

    expect(mockMusicApi.getTracks.calls.count()).toBe(callsBefore);
    const visibleTitles = Array.from(el.querySelectorAll('.track-row__title')).map((n) =>
      n.textContent?.trim()
    );
    expect(visibleTitles).toEqual(['Solar Echoes']);
  });

  it('should display active listener counter and shuffle to a different track', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(mockMusicApi.pingListener).toHaveBeenCalled();
    expect(el.querySelector('.listener-pill')?.textContent).toContain('3 LISTENING');

    const shuffleBtn = Array.from(el.querySelectorAll<HTMLButtonElement>('.fx-pill')).find((b) =>
      b.textContent?.includes('shuffle')
    );
    expect(shuffleBtn).toBeTruthy();
    shuffleBtn?.click();
    fixture.detectChanges();

    const player = TestBed.inject(SoloPlayerService);
    expect(player.isShuffleOn()).toBeTrue();

    const nextBtn = el.querySelector<HTMLButtonElement>('button[aria-label="Next track"]');
    nextBtn?.click();
    fixture.detectChanges();

    expect(player.currentTrack().video_id).toBe('xyz789');
  });

  it('should keep duo mode optional, open popup modal via callout banner, render dancing gaze stage on live, and support mobile tabs', async () => {
    const el = fixture.nativeElement as HTMLElement;
    const jam = TestBed.inject(SoloJamService);
    const player = TestBed.inject(SoloPlayerService);

    // Pure solo mode by default: single callout banner, no duplicate topbar pill, vinyl disc visible
    expect(jam.phase()).toBe('off');
    expect(el.querySelector('.duo-invite-pill')).toBeFalsy();
    expect(el.querySelector('.duo-callout-banner')).toBeTruthy();
    expect(el.querySelector('.solo-duo-drawer')).toBeFalsy();
    expect(el.querySelector('.vinyl-disc')).toBeTruthy();
    expect(el.querySelector('.duo-gaze-stage')).toBeFalsy();

    // Active track row displays live equalizer bars
    const activeRow = el.querySelector('.track-row.is-active');
    expect(activeRow?.querySelector('.track-eq')).toBeTruthy();

    // Mobile pane toggle switches between deck and queue
    const mainEl = el.querySelector<HTMLElement>('.solo-sanctuary');
    expect(mainEl?.getAttribute('data-mobile-pane')).toBe('deck');
    const queueTab = Array.from(el.querySelectorAll<HTMLButtonElement>('.solo-mobile-tabs__btn')).find((b) =>
      b.textContent?.includes('tracks')
    );
    queueTab?.click();
    fixture.detectChanges();
    expect(mainEl?.getAttribute('data-mobile-pane')).toBe('queue');

    // Open optional Duo invite popup from callout banner
    el.querySelector<HTMLButtonElement>('.duo-callout-banner')?.click();
    await Promise.resolve();
    fixture.detectChanges();
    expect(el.querySelector('.duo-modal-backdrop')).toBeTruthy();
    expect(el.querySelector('.duo-modal-card.solo-duo-drawer')).toBeTruthy();

    // Close popup with Escape
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(jam.phase()).toBe('off');
    expect(el.querySelector('.duo-modal-backdrop')).toBeFalsy();

    // Open join gate via code
    await jam.inspectCodeForGate('moon-42');
    fixture.detectChanges();

    expect(mockMusicApi.getJam).toHaveBeenCalledWith('MOON-42');
    expect(jam.phase()).toBe('gate');
    expect(el.querySelector('.duo-tap-gate')).toBeTruthy();

    // Unlock audio and enter live duo view: vinyl disc removed, dancing cartoon gaze stage active
    jam.unlockAndJoin();
    fixture.detectChanges();

    expect(jam.phase()).toBe('live');
    expect(player.currentTrack().video_id).toBe('xyz789');
    expect(player.isPlaying()).toBeTrue();
    expect(el.querySelector('.duo-stage-hud')).toBeTruthy();
    expect(el.querySelector('.vinyl-disc')).toBeFalsy();
    expect(el.querySelector('.duo-gaze-stage')).toBeTruthy();
    expect(el.querySelectorAll('.duo-dance-char').length).toBe(2);
    expect(el.querySelector('.duo-travel-song')).toBeTruthy();

    jam.sendWhisper('this drop hits');
    jam.sendReaction('🫶');
    fixture.detectChanges();

    expect(el.querySelector('.duo-whisper-chip')?.textContent).toContain('this drop hits');
    expect(el.querySelectorAll('.duo-floating-react').length).toBe(1);

    // Leaving duo returns cleanly to pure solo mode with vinyl disc restored
    const leaveBtn = Array.from(el.querySelectorAll<HTMLButtonElement>('.duo-voice-bar .fx-pill')).find((b) =>
      b.textContent?.includes('back to solo')
    );
    leaveBtn?.click();
    fixture.detectChanges();

    expect(jam.phase()).toBe('off');
    expect(el.querySelector('.duo-stage-hud')).toBeFalsy();
    expect(el.querySelector('.duo-gaze-stage')).toBeFalsy();
    expect(el.querySelector('.vinyl-disc')).toBeTruthy();
  });

  it('should create custom playlists, add/remove tracks, switch playlist views, and delete playlists', async () => {
    const el = fixture.nativeElement as HTMLElement;

    // Click "+ new playlist" chip
    const newBtn = el.querySelector<HTMLButtonElement>('.genre-chip--new');
    expect(newBtn).toBeTruthy();
    newBtn?.click();
    fixture.detectChanges();

    expect(el.querySelector('.playlist-modal-card')).toBeTruthy();

    // Create a playlist named "2AM Drive"
    const nameInput = el.querySelector<HTMLInputElement>('.playlist-create-form input');
    expect(nameInput).toBeTruthy();
    if (nameInput) {
      nameInput.value = '2AM Drive';
      nameInput.dispatchEvent(new Event('input'));
    }
    fixture.detectChanges();

    const form = el.querySelector<HTMLFormElement>('.playlist-create-form');
    form?.dispatchEvent(new Event('submit'));
    await Promise.resolve();
    fixture.detectChanges();

    expect(el.querySelector('.playlist-modal-card')).toBeFalsy();
    const plChip = el.querySelector<HTMLButtonElement>('.genre-chip--playlist');
    expect(plChip?.textContent).toContain('2AM Drive (0)');
    expect(el.querySelector('.solo-queue-head')?.textContent).toContain('PLAYLIST · 2AM DRIVE');

    // Return to 'all' and save "Solar Echoes" via its row "+" button
    const allChip = Array.from(el.querySelectorAll<HTMLButtonElement>('.genre-chip')).find((b) =>
      b.textContent?.trim() === 'all'
    );
    allChip?.click();
    fixture.detectChanges();

    const rowAddBtns = el.querySelectorAll<HTMLButtonElement>('.track-row__pl-btn');
    expect(rowAddBtns.length).toBe(2);
    rowAddBtns[1].click();
    fixture.detectChanges();

    expect(el.querySelector('.playlist-target-preview')?.textContent).toContain('Solar Echoes');
    const pickerRow = el.querySelector<HTMLButtonElement>('.playlist-picker-row');
    pickerRow?.click();
    fixture.detectChanges();
    expect(pickerRow?.textContent).toContain('saved');

    el.querySelector<HTMLButtonElement>('.playlist-modal-card .duo-modal-close')?.click();
    fixture.detectChanges();

    // Switch back into "2AM Drive" playlist and verify Solar Echoes is listed, then remove & delete
    el.querySelector<HTMLButtonElement>('.genre-chip--playlist')?.click();
    fixture.detectChanges();
    expect(el.querySelectorAll('.track-row').length).toBe(1);
    expect(el.querySelector('.track-row__title')?.textContent).toContain('Solar Echoes');

    el.querySelector<HTMLButtonElement>('.track-row__pl-btn--remove')?.click();
    fixture.detectChanges();
    expect(el.querySelectorAll('.track-row').length).toBe(0);

    el.querySelector<HTMLButtonElement>('.queue-head-del')?.click();
    fixture.detectChanges();
    expect(el.querySelector('.genre-chip--playlist')).toBeFalsy();
  });
});

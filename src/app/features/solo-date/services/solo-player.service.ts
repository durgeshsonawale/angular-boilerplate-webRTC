import { isPlatformBrowser } from '@angular/common';
import {
  DestroyRef,
  Injectable,
  PLATFORM_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, map, of, switchMap, tap, timer } from 'rxjs';
import { MoodPreset, MusicTrack, UserPlaylist } from '../models/solo-date.models';
import { LikedTracksStoreService } from './liked-tracks-store.service';
import { MusicApiService } from './music-api.service';
import { PlaylistsStoreService } from './playlists-store.service';

export const YT_STATE = {
  UNSTARTED: -1,
  ENDED: 0,
  PLAYING: 1,
  PAUSED: 2,
  BUFFERING: 3,
  CUED: 5,
} as const;

export interface YtPlayerInstance {
  loadVideoById(videoId: string): void;
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  setPlaybackRate(rate: number): void;
  setVolume?(volume: number): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  destroy(): void;
}

export interface LocalSyncSnapshot {
  track: MusicTrack;
  mood: string;
  playing: boolean;
  positionSeconds: number;
  playbackRate: number;
  actionLabel?: string;
}

interface YtWindow {
  YT?: {
    Player: new (
      el: HTMLElement | string,
      opts: {
        height: string;
        width: string;
        videoId?: string;
        playerVars?: Record<string, number | string>;
        events?: {
          onReady?: () => void;
          onError?: () => void;
          onStateChange?: (event: { data: number }) => void;
        };
      }
    ) => YtPlayerInstance;
  };
  onYouTubeIframeAPIReady?: () => void;
}

export const DEFAULT_MOODS: MoodPreset[] = [
  {
    id: 'night',
    label: 'late night',
    bpm_label: '84 BPM',
    accent_a: '#a855f7',
    accent_b: '#38f9d7',
    default_query: 'late night chill synth lofi',
  },
  {
    id: 'main',
    label: 'main character',
    bpm_label: '112 BPM',
    accent_a: '#ff4818',
    accent_b: '#ffbe0b',
    default_query: 'confident indie pop groove',
  },
  {
    id: 'focus',
    label: 'soft focus',
    bpm_label: '76 BPM',
    accent_a: '#4361ee',
    accent_b: '#6ee7b7',
    default_query: 'deep focus ambient',
  },
  {
    id: 'rain',
    label: 'rainy heart',
    bpm_label: '70 BPM',
    accent_a: '#ff2e63',
    accent_b: '#64dfdf',
    default_query: 'moody soulful r&b lofi',
  },
  {
    id: 'euphoria',
    label: 'euphoria',
    bpm_label: '124 BPM',
    accent_a: '#38f9d7',
    accent_b: '#f15bb5',
    default_query: 'uplifting melodic house',
  },
];

const DEFAULT_GENRES: string[] = [
  'all',
  'lo-fi',
  'synthwave',
  'r&b',
  'ambient',
  'electronic',
  'hip-hop',
  'house',
];

const LOCAL_FALLBACK_TRACKS: MusicTrack[] = [
  {
    video_id: 'jfKfPfyJRdk',
    title: 'lofi hip hop radio - beats to relax/study to',
    artist: 'Lofi Girl',
    genre: 'lo-fi',
    mood: 'night',
    duration_seconds: 204,
    duration_label: '03:24',
    bpm: 84,
    emoji: '🌙',
  },
  {
    video_id: '4xDzrJKXOOY',
    title: 'synthwave radio - chill synth / retro beats',
    artist: 'Lofi Girl Synthwave',
    genre: 'synthwave',
    mood: 'night',
    duration_seconds: 218,
    duration_label: '03:38',
    bpm: 88,
    emoji: '✨',
  },
];

const MOOD_CHORDS: Record<string, number[][]> = {
  night: [
    [220, 261.63, 329.63, 392],
    [174.61, 220, 261.63, 329.63],
  ],
  main: [
    [261.63, 329.63, 392, 493.88],
    [293.66, 349.23, 440, 523.25],
  ],
  focus: [
    [196, 246.94, 293.66, 369.99],
    [164.81, 220, 246.94, 329.63],
  ],
  rain: [
    [174.61, 207.65, 261.63, 311.13],
    [155.56, 196, 233.08, 293.66],
  ],
  euphoria: [
    [293.66, 369.99, 440, 554.37],
    [329.63, 415.3, 493.88, 659.25],
  ],
};

/**
 * Root-level persistent audio & YouTube playback controller for After Hours.
 * Survives Angular route/tab transitions so music continues seamlessly across tabs.
 */
@Injectable({
  providedIn: 'root',
})
export class SoloPlayerService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly musicApi = inject(MusicApiService, { optional: true });
  private readonly likedStore = inject(LikedTracksStoreService);
  private readonly playlistsStore = inject(PlaylistsStoreService);

  readonly likedTracks = this.likedStore.likedTracks;
  readonly likedIds = this.likedStore.likedIds;
  readonly playlists = this.playlistsStore.playlists;
  readonly savedPlaylistTrackIds = this.playlistsStore.savedTrackIds;

  readonly moods = signal<MoodPreset[]>(DEFAULT_MOODS);
  readonly genres = signal<string[]>(DEFAULT_GENRES);
  readonly selectedMood = signal<string>('night');
  readonly selectedGenre = signal<string>('all');
  readonly selectedPlaylistId = signal<string | null>(null);
  readonly searchDraft = signal('');
  readonly dateNote = signal('no notifications · just candlelight, vinyl & warm synths');

  private readonly loadedTracks = signal<MusicTrack[]>(LOCAL_FALLBACK_TRACKS);
  private readonly fetchedQuery = signal('');
  readonly currentTrack = signal<MusicTrack>(LOCAL_FALLBACK_TRACKS[0]);
  readonly isLoading = signal(false);

  readonly isPlaying = signal(false);
  readonly isBuffering = signal(false);
  readonly elapsedSeconds = signal(0);
  readonly liveDurationSeconds = signal(0);
  readonly playbackRate = signal<number>(1);
  readonly isRainOn = signal(false);
  readonly is8dOn = signal(false);
  readonly isLoopOn = signal(false);
  readonly isShuffleOn = signal(false);
  readonly isDucked = signal(false);
  readonly activeListeners = signal(0);

  readonly activeMood = computed(
    () => this.moods().find((m) => m.id === this.selectedMood()) ?? DEFAULT_MOODS[0]
  );

  readonly activePlaylist = computed<UserPlaylist | null>(() => {
    const id = this.selectedPlaylistId();
    if (!id) {
      return null;
    }
    return this.playlists().find((pl) => pl.id === id) ?? null;
  });

  readonly tracks = computed<MusicTrack[]>(() => {
    const activePl = this.activePlaylist();
    const isLikedTab = !activePl && this.selectedGenre() === 'liked';
    const isLocalCollection = Boolean(activePl) || isLikedTab;
    const list = activePl
      ? activePl.tracks
      : isLikedTab
        ? this.likedStore.likedTracks()
        : this.loadedTracks();
    const draft = this.searchDraft().trim().toLowerCase();
    const fetched = this.fetchedQuery().trim().toLowerCase();
    if (!draft || (!isLocalCollection && draft === fetched)) {
      return list;
    }
    const tokens = draft.split(/\s+/).filter(Boolean);
    return list.filter((track) => {
      const haystack = `${track.title} ${track.artist} ${track.genre} ${track.album ?? ''}`.toLowerCase();
      return tokens.every((tok) => haystack.includes(tok));
    });
  });

  readonly effectiveDurationSeconds = computed(() =>
    Math.max(1, this.liveDurationSeconds() || this.currentTrack().duration_seconds || 1)
  );

  readonly spinDuration = computed(() => `${(4.5 / this.playbackRate()).toFixed(2)}s`);

  readonly progressPercent = computed(() => {
    const dur = this.effectiveDurationSeconds();
    return Math.min(100, Math.max(0, (this.elapsedSeconds() / dur) * 100));
  });

  private readonly fetchTrigger$ = new Subject<{
    mood: string;
    genre: string;
    query: string;
    immediate: boolean;
  }>();

  private hostElement: HTMLElement | null = null;
  private initialized = false;
  private inLoungeView = false;
  private listenerTimer: ReturnType<typeof setInterval> | null = null;
  private readonly listenerClientId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `listener-${Math.random().toString(36).slice(2, 10)}`;
  private shuffleHistory: string[] = [];
  private shuffledCycleIds = new Set<string>();

  private audioCtx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private pannerNode: StereoPannerNode | null = null;
  private rainGain: GainNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private chordTimer: ReturnType<typeof setInterval> | null = null;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private orbitTimer: ReturnType<typeof setInterval> | null = null;
  private chordStep = 0;
  private orbitPhase = 0;

  private ytPlayer: YtPlayerInstance | null = null;
  private ytReady = false;
  private ytEmbedFailed = false;
  private loadedVideoId: string | null = null;
  private scrubHoldUntil = 0;
  private ytInitStartedAt = 0;
  private lastFallbackTickAt = 0;
  private endedHandledForVideo: string | null = null;
  private syncListener: ((payload: LocalSyncSnapshot) => void) | null = null;
  private suppressSyncBroadcast = false;

  constructor() {
    this.destroyRef.onDestroy(() => this.teardownAudioAndPlayer());
    this.setupSearchPipeline();

    if (isPlatformBrowser(this.platformId) && typeof document !== 'undefined') {
      const onVisibility = () => {
        if (!document.hidden && this.isPlaying() && this.ytReady && !this.ytEmbedFailed) {
          this.syncFromYtPlayer();
        }
      };
      document.addEventListener('visibilitychange', onVisibility);
      this.destroyRef.onDestroy(() => document.removeEventListener('visibilitychange', onVisibility));
    }
  }

  /** Attach the persistent root DOM element that mounts YouTube's hidden IFrame player. */
  registerHost(element: HTMLElement | null): void {
    if (!element || this.hostElement === element) {
      return;
    }
    this.hostElement = element;
    if (this.isPlaying() && !this.ytPlayer && !this.ytEmbedFailed) {
      this.playViaYouTubeOrFallback(this.currentTrack().video_id);
    }
  }

  /** Load moods, genres, and initial catalog once per app session. */
  ensureInitialized(): void {
    if (this.initialized) {
      return;
    }
    this.initialized = true;
    void this.likedStore.loadAll();
    void this.playlistsStore.loadAll();

    this.musicApi
      ?.getMoods()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          if (res.moods.length > 0) {
            this.moods.set(res.moods);
          }
          if (res.genres.length > 0) {
            this.genres.set(res.genres);
          }
        },
        error: () => {
          // Keep built-in mood & genre defaults when offline
        },
      });

    this.triggerFetch(true);
  }

  selectMood(moodId: string): void {
    this.selectedMood.set(moodId);
    this.selectedPlaylistId.set(null);
    if (this.selectedGenre() === 'liked') {
      this.selectedGenre.set('all');
    }
    this.elapsedSeconds.set(0);
    this.liveDurationSeconds.set(0);
    this.triggerFetch(true);
    this.emitLocalSync(`shifted mood -> ${moodId}`);
  }

  selectGenre(genre: string): void {
    this.selectedPlaylistId.set(null);
    this.selectedGenre.set(genre);
    if (genre === 'liked') {
      const favs = this.likedStore.likedTracks();
      if (favs.length > 0 && !this.isPlaying()) {
        this.currentTrack.set(favs[0]);
        this.elapsedSeconds.set(0);
        this.liveDurationSeconds.set(0);
      }
      return;
    }
    this.elapsedSeconds.set(0);
    this.liveDurationSeconds.set(0);
    this.triggerFetch(true);
  }

  selectPlaylist(playlistId: string): void {
    const target = this.playlists().find((pl) => pl.id === playlistId);
    if (!target) {
      return;
    }
    this.selectedPlaylistId.set(playlistId);
    if (target.tracks.length > 0 && !this.isPlaying()) {
      this.currentTrack.set(target.tracks[0]);
      this.elapsedSeconds.set(0);
      this.liveDurationSeconds.set(0);
    }
  }

  setSearchDraft(query: string): void {
    this.searchDraft.set(query);
    if (this.selectedPlaylistId() || this.selectedGenre() === 'liked') {
      return;
    }
    this.triggerFetch(false);
  }

  submitSearch(): void {
    if (this.selectedPlaylistId() || this.selectedGenre() === 'liked') {
      return;
    }
    this.triggerFetch(true);
  }

  async createPlaylist(
    name: string,
    emoji = '🎧',
    initialTrack?: MusicTrack | null
  ): Promise<UserPlaylist | null> {
    return this.playlistsStore.createPlaylist(name, emoji, initialTrack);
  }

  toggleTrackInPlaylist(playlistId: string, track: MusicTrack): void {
    void this.playlistsStore.toggleTrackInPlaylist(playlistId, track);
  }

  removeTrackFromPlaylist(playlistId: string, videoId: string): void {
    void this.playlistsStore.removeTrackFromPlaylist(playlistId, videoId);
  }

  deletePlaylist(playlistId: string): void {
    if (this.selectedPlaylistId() === playlistId) {
      this.selectedPlaylistId.set(null);
    }
    void this.playlistsStore.deletePlaylist(playlistId);
  }

  isTrackInAnyPlaylist(videoId: string): boolean {
    return this.playlistsStore.isTrackSavedAnywhere(videoId);
  }

  isTrackInPlaylist(playlistId: string, videoId: string): boolean {
    return this.playlistsStore.isTrackInPlaylist(playlistId, videoId);
  }

  toggleLike(track: MusicTrack): void {
    void this.likedStore.toggleLike(track);
  }

  isLiked(videoId: string): boolean {
    return this.likedStore.isLiked(videoId);
  }

  setDateNote(note: string): void {
    this.dateNote.set(note);
  }

  selectTrack(index: number): void {
    const list = this.tracks();
    if (index < 0 || index >= list.length) {
      return;
    }
    const chosen = list[index];
    this.activateTrack(chosen, true);
    this.emitLocalSync(`played ${chosen.title}`);
  }

  togglePlay(): void {
    const next = !this.isPlaying();
    this.setPlaying(next);
    this.emitLocalSync(next ? 'pressed play' : 'paused playback');
  }

  prevTrack(): void {
    const list = this.tracks();
    if (!list.length) {
      return;
    }
    if (this.isShuffleOn() && this.shuffleHistory.length > 0) {
      const prevId = this.shuffleHistory.pop();
      const prevTrack = list.find((t) => t.video_id === prevId);
      if (prevTrack) {
        this.activateTrack(prevTrack, this.isPlaying());
        this.emitLocalSync(`skipped to ${prevTrack.title}`);
        return;
      }
    }
    const idx = list.findIndex((t) => t.video_id === this.currentTrack().video_id);
    const prevIdx = idx <= 0 ? list.length - 1 : idx - 1;
    this.activateTrack(list[prevIdx], this.isPlaying());
    this.emitLocalSync(`skipped to ${list[prevIdx].title}`);
  }

  nextTrack(): void {
    const list = this.tracks();
    if (!list.length) {
      return;
    }
    if (this.isShuffleOn() && list.length > 1) {
      const currentId = this.currentTrack().video_id;
      this.shuffledCycleIds.add(currentId);
      let pool = list.filter((t) => !this.shuffledCycleIds.has(t.video_id));
      if (!pool.length) {
        this.shuffledCycleIds.clear();
        this.shuffledCycleIds.add(currentId);
        pool = list.filter((t) => t.video_id !== currentId);
      }
      const picked = pool[Math.floor(Math.random() * pool.length)] ?? list[0];
      this.shuffleHistory = [...this.shuffleHistory.slice(-29), currentId];
      this.shuffledCycleIds.add(picked.video_id);
      this.activateTrack(picked, this.isPlaying());
      this.emitLocalSync(`skipped to ${picked.title}`);
      return;
    }
    const idx = list.findIndex((t) => t.video_id === this.currentTrack().video_id);
    const nextIdx = idx < 0 ? 0 : (idx + 1) % list.length;
    this.activateTrack(list[nextIdx], this.isPlaying());
    this.emitLocalSync(`skipped to ${list[nextIdx].title}`);
  }

  scrubToPercent(pct: number): void {
    const dur = this.effectiveDurationSeconds();
    const targetSec = Math.max(0, Math.min(dur, (pct / 100) * dur));
    this.elapsedSeconds.set(targetSec);
    this.scrubHoldUntil = performance.now() + 750;
    if (this.ytReady && this.ytPlayer && !this.ytEmbedFailed) {
      this.ytPlayer.seekTo(targetSec, true);
    }
    this.emitLocalSync('scrubbed timeline');
  }

  setRate(rate: number): void {
    this.playbackRate.set(rate);
    if (this.ytReady && this.ytPlayer && !this.ytEmbedFailed) {
      this.ytPlayer.setPlaybackRate(rate);
    }
    if (this.isPlaying()) {
      this.restartChordTimer();
    }
    this.emitLocalSync(`set speed ${rate}x`);
  }

  registerLocalSyncListener(listener: ((payload: LocalSyncSnapshot) => void) | null): void {
    this.syncListener = listener;
  }

  setVolumeDucking(ducked: boolean): void {
    this.isDucked.set(ducked);
    if (this.ytReady && this.ytPlayer && !this.ytEmbedFailed) {
      this.ytPlayer.setVolume?.(ducked ? 32 : 100);
    }
    if (this.masterGain && this.audioCtx) {
      this.masterGain.gain.setTargetAtTime(ducked ? 0.06 : 0.2, this.audioCtx.currentTime, 0.1);
    }
  }

  applyRemoteSync(options: {
    track?: MusicTrack | null;
    mood?: string | null;
    playing: boolean;
    positionSeconds: number;
    playbackRate: number;
    forceSeek?: boolean;
  }): void {
    this.suppressSyncBroadcast = true;
    try {
      if (options.mood && options.mood !== this.selectedMood()) {
        this.selectedMood.set(options.mood);
        this.triggerFetch(true);
      }

      if (options.track && options.track.video_id) {
        this.upsertLoadedTrack(options.track);
        const currentId = this.currentTrack().video_id;
        if (currentId !== options.track.video_id) {
          this.currentTrack.set(options.track);
          this.liveDurationSeconds.set(options.track.duration_seconds || 0);
          this.endedHandledForVideo = null;
        }
      }

      const targetRate = Number.isFinite(options.playbackRate) ? options.playbackRate : 1;
      if (this.playbackRate() !== targetRate) {
        this.playbackRate.set(targetRate);
        if (this.ytReady && this.ytPlayer && !this.ytEmbedFailed) {
          this.ytPlayer.setPlaybackRate(targetRate);
        }
      }

      const targetPos = Math.max(0, options.positionSeconds);
      const trackChanged =
        options.track?.video_id && this.loadedVideoId !== options.track.video_id;
      const drift = Math.abs(this.elapsedSeconds() - targetPos);

      if (options.forceSeek || trackChanged || drift > 1.5) {
        this.elapsedSeconds.set(targetPos);
        this.scrubHoldUntil = performance.now() + 900;
      }

      this.setPlaying(options.playing);

      if (
        options.playing &&
        this.ytReady &&
        this.ytPlayer &&
        !this.ytEmbedFailed &&
        (options.forceSeek || trackChanged || drift > 1.5)
      ) {
        this.ytPlayer.seekTo(targetPos, true);
      }
    } finally {
      this.suppressSyncBroadcast = false;
    }
  }

  toggleRain(): void {
    const next = !this.isRainOn();
    this.isRainOn.set(next);
    this.applyRainAudio(next);
  }

  toggle8d(): void {
    const next = !this.is8dOn();
    this.is8dOn.set(next);
    this.syncOrbitTimer();
  }

  toggleLoop(): void {
    this.isLoopOn.update((v) => !v);
  }

  toggleShuffle(): void {
    const next = !this.isShuffleOn();
    this.isShuffleOn.set(next);
    this.shuffledCycleIds.clear();
    if (next) {
      this.shuffledCycleIds.add(this.currentTrack().video_id);
    } else {
      this.shuffleHistory = [];
    }
  }

  setLoungeViewActive(active: boolean): void {
    this.inLoungeView = active;
    this.refreshListenerPresence();
  }

  syncFromYtPlayer(): void {
    if (!this.ytPlayer || !this.ytReady) {
      return;
    }

    const actualDur = this.ytPlayer.getDuration?.() ?? 0;
    if (Number.isFinite(actualDur) && actualDur > 0) {
      this.liveDurationSeconds.set(actualDur);
    }

    const state = this.ytPlayer.getPlayerState?.() ?? YT_STATE.UNSTARTED;
    if (state === YT_STATE.PLAYING) {
      this.isBuffering.set(false);
      this.endedHandledForVideo = null;
      this.stopAmbientSynthOnly();
      if (performance.now() >= this.scrubHoldUntil) {
        const current = this.ytPlayer.getCurrentTime?.() ?? 0;
        if (Number.isFinite(current) && current >= 0) {
          this.elapsedSeconds.set(current);
        }
      }
      return;
    }

    if (state === YT_STATE.ENDED) {
      this.isBuffering.set(false);
      const videoId = this.currentTrack().video_id;
      if (this.endedHandledForVideo !== videoId) {
        this.endedHandledForVideo = videoId;
        this.handleTrackEnded();
      }
      return;
    }

    if (state === YT_STATE.PAUSED) {
      this.isBuffering.set(false);
      if (performance.now() >= this.scrubHoldUntil) {
        const current = this.ytPlayer.getCurrentTime?.() ?? 0;
        if (Number.isFinite(current) && current > 0) {
          this.elapsedSeconds.set(current);
        }
      }
      return;
    }

    this.isBuffering.set(this.isPlaying());
  }

  private setupSearchPipeline(): void {
    this.fetchTrigger$
      .pipe(
        switchMap((req) => (req.immediate ? of(req) : timer(300).pipe(map(() => req)))),
        tap(() => this.isLoading.set(true)),
        switchMap((req) => {
          if (!this.musicApi) {
            return of({ res: null, rawQuery: req.query });
          }
          return this.musicApi.getTracks(req.mood, req.genre, req.query).pipe(
            map((res) => ({ res, rawQuery: req.query })),
            catchError(() => of({ res: null, rawQuery: req.query }))
          );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(({ res, rawQuery }) => {
        this.isLoading.set(false);
        if (!res) {
          return;
        }
        this.fetchedQuery.set(rawQuery);
        this.loadedTracks.set(res.tracks);
        if (res.tracks.length > 0 && !this.isPlaying() && !this.suppressSyncBroadcast) {
          this.currentTrack.set(res.tracks[0]);
          this.elapsedSeconds.set(0);
          this.liveDurationSeconds.set(0);
        }
      });
  }

  private emitLocalSync(actionLabel: string): void {
    if (this.suppressSyncBroadcast || !this.syncListener) {
      return;
    }
    this.syncListener({
      track: this.currentTrack(),
      mood: this.selectedMood(),
      playing: this.isPlaying(),
      positionSeconds: this.elapsedSeconds(),
      playbackRate: this.playbackRate(),
      actionLabel,
    });
  }

  private upsertLoadedTrack(track: MusicTrack): void {
    this.loadedTracks.update((prev) => {
      if (prev.some((t) => t.video_id === track.video_id)) {
        return prev;
      }
      return [track, ...prev];
    });
  }

  private triggerFetch(immediate: boolean): void {
    this.fetchTrigger$.next({
      mood: this.selectedMood(),
      genre: this.selectedGenre(),
      query: this.searchDraft().trim(),
      immediate,
    });
  }

  private handleTrackEnded(): void {
    if (this.isLoopOn()) {
      this.elapsedSeconds.set(0);
      this.scrubHoldUntil = performance.now() + 750;
      if (this.ytReady && this.ytPlayer && !this.ytEmbedFailed) {
        this.ytPlayer.seekTo(0, true);
        this.ytPlayer.playVideo();
      }
      return;
    }
    this.nextTrack();
  }

  private activateTrack(track: MusicTrack, shouldPlay: boolean): void {
    this.currentTrack.set(track);
    this.elapsedSeconds.set(0);
    this.liveDurationSeconds.set(0);
    this.endedHandledForVideo = null;
    if (shouldPlay) {
      this.setPlaying(true);
    } else if (this.ytReady && this.ytPlayer && !this.ytEmbedFailed) {
      this.loadedVideoId = track.video_id;
      this.ytPlayer.loadVideoById(track.video_id);
      this.ytPlayer.pauseVideo();
    }
  }

  private setPlaying(playing: boolean): void {
    this.isPlaying.set(playing);
    this.clearTimers();
    this.refreshListenerPresence();

    if (!playing) {
      this.isBuffering.set(false);
      if (this.ytReady && this.ytPlayer) {
        this.ytPlayer.pauseVideo();
      }
      return;
    }

    const track = this.currentTrack();
    this.endedHandledForVideo = null;
    if (isPlatformBrowser(this.platformId) && track.video_id && !this.ytEmbedFailed) {
      this.playViaYouTubeOrFallback(track.video_id);
    } else {
      this.isBuffering.set(false);
      this.startAmbientSynth();
    }

    this.lastFallbackTickAt = performance.now();
    this.tickTimer = setInterval(() => this.pollPlaybackTimeline(), 250);
  }

  private pollPlaybackTimeline(): void {
    if (!this.isPlaying()) {
      return;
    }

    if (this.ytReady && this.ytPlayer && !this.ytEmbedFailed) {
      this.syncFromYtPlayer();
      return;
    }

    if (!this.ytEmbedFailed) {
      this.isBuffering.set(true);
      if (this.ytInitStartedAt && performance.now() - this.ytInitStartedAt > 7000) {
        this.ytEmbedFailed = true;
        this.isBuffering.set(false);
        this.lastFallbackTickAt = performance.now();
        this.startAmbientSynth();
      }
      return;
    }

    const now = performance.now();
    const deltaSec = ((now - this.lastFallbackTickAt) / 1000) * this.playbackRate();
    this.lastFallbackTickAt = now;
    const dur = this.effectiveDurationSeconds();
    const next = this.elapsedSeconds() + deltaSec;
    if (next >= dur) {
      this.handleTrackEnded();
    } else {
      this.elapsedSeconds.set(next);
    }
  }

  private playViaYouTubeOrFallback(videoId: string): void {
    const w = window as unknown as YtWindow;
    if (this.ytReady && this.ytPlayer) {
      this.isBuffering.set(true);
      if (this.loadedVideoId !== videoId) {
        this.loadedVideoId = videoId;
        this.ytPlayer.loadVideoById(videoId);
      } else {
        const target = this.elapsedSeconds();
        const ytNow = this.ytPlayer.getCurrentTime?.() ?? 0;
        if (Math.abs(ytNow - target) > 1.5) {
          this.ytPlayer.seekTo(target, true);
        }
        this.ytPlayer.playVideo();
      }
      this.ytPlayer.setPlaybackRate(this.playbackRate());
      return;
    }

    this.isBuffering.set(true);
    if (!this.ytInitStartedAt) {
      this.ytInitStartedAt = performance.now();
    }

    if (typeof document === 'undefined' || !this.hostElement) {
      this.ytEmbedFailed = true;
      this.isBuffering.set(false);
      this.startAmbientSynth();
      return;
    }

    const mountPlayer = () => {
      const host = this.hostElement;
      if (!host || !w.YT?.Player || this.ytPlayer) {
        return;
      }
      this.loadedVideoId = videoId;
      this.ytPlayer = new w.YT.Player(host, {
        height: '1',
        width: '1',
        videoId,
        playerVars: { autoplay: 1, controls: 0, playsinline: 1 },
        events: {
          onReady: () => {
            this.ytReady = true;
            this.ytEmbedFailed = false;
            const current = this.currentTrack();
            if (current.video_id && this.loadedVideoId !== current.video_id) {
              this.loadedVideoId = current.video_id;
              this.ytPlayer?.loadVideoById(current.video_id);
            }
            if (this.isPlaying()) {
              this.stopAmbientSynthOnly();
              this.ytPlayer?.setVolume?.(this.isDucked() ? 32 : 100);
              this.ytPlayer?.setPlaybackRate(this.playbackRate());
              if (this.elapsedSeconds() > 1) {
                this.ytPlayer?.seekTo(this.elapsedSeconds(), true);
              }
              this.ytPlayer?.playVideo();
            } else {
              this.ytPlayer?.pauseVideo();
            }
          },
          onError: () => {
            this.ytEmbedFailed = true;
            this.isBuffering.set(false);
            this.lastFallbackTickAt = performance.now();
            if (this.isPlaying()) {
              this.startAmbientSynth();
            }
          },
          onStateChange: (ev) => {
            if (ev.data === YT_STATE.PLAYING) {
              this.syncFromYtPlayer();
            } else if (ev.data === YT_STATE.BUFFERING) {
              this.isBuffering.set(this.isPlaying());
            } else if (ev.data === YT_STATE.PAUSED) {
              this.isBuffering.set(false);
              this.syncFromYtPlayer();
            } else if (ev.data === YT_STATE.ENDED && this.isPlaying()) {
              const id = this.currentTrack().video_id;
              if (this.endedHandledForVideo !== id) {
                this.endedHandledForVideo = id;
                this.handleTrackEnded();
              }
            }
          },
        },
      });
    };

    if (w.YT?.Player) {
      mountPlayer();
      return;
    }

    const existing = document.getElementById('yt-iframe-api');
    if (!existing) {
      const prevCallback = w.onYouTubeIframeAPIReady;
      w.onYouTubeIframeAPIReady = () => {
        prevCallback?.();
        mountPlayer();
      };
      const script = document.createElement('script');
      script.id = 'yt-iframe-api';
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        this.ytEmbedFailed = true;
        this.isBuffering.set(false);
        this.lastFallbackTickAt = performance.now();
        if (this.isPlaying()) {
          this.startAmbientSynth();
        }
      };
      document.head.appendChild(script);
    }
  }

  private ensureAudioContext(): void {
    if (!isPlatformBrowser(this.platformId) || this.audioCtx) {
      if (this.audioCtx?.state === 'suspended') {
        void this.audioCtx.resume();
      }
      return;
    }
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) {
      return;
    }
    this.audioCtx = new Ctx();
    this.masterGain = this.audioCtx.createGain();
    this.masterGain.gain.value = 0.2;
    if (this.audioCtx.createStereoPanner) {
      this.pannerNode = this.audioCtx.createStereoPanner();
      this.masterGain.connect(this.pannerNode);
      this.pannerNode.connect(this.audioCtx.destination);
    } else {
      this.masterGain.connect(this.audioCtx.destination);
    }
    this.syncOrbitTimer();
  }

  private syncOrbitTimer(): void {
    if (this.orbitTimer) {
      clearInterval(this.orbitTimer);
      this.orbitTimer = null;
    }
    if (!this.pannerNode || !this.audioCtx) {
      return;
    }
    if (!this.is8dOn()) {
      this.pannerNode.pan.setValueAtTime(0, this.audioCtx.currentTime);
      return;
    }
    this.orbitTimer = setInterval(() => {
      if (this.pannerNode && this.audioCtx && this.is8dOn()) {
        this.orbitPhase += 0.08;
        this.pannerNode.pan.setValueAtTime(
          Math.sin(this.orbitPhase) * 0.85,
          this.audioCtx.currentTime
        );
      }
    }, 50);
  }

  private startAmbientSynth(): void {
    this.ensureAudioContext();
    this.triggerWarmChord();
    this.restartChordTimer();
  }

  private stopAmbientSynthOnly(): void {
    if (this.chordTimer) {
      clearInterval(this.chordTimer);
      this.chordTimer = null;
    }
  }

  private restartChordTimer(): void {
    this.stopAmbientSynthOnly();
    if (!this.audioCtx || (this.ytReady && !this.ytEmbedFailed)) {
      return;
    }
    this.chordTimer = setInterval(
      () => this.triggerWarmChord(),
      Math.round(2100 / this.playbackRate())
    );
  }

  private triggerWarmChord(): void {
    if (!this.audioCtx || !this.masterGain || !this.isPlaying()) {
      return;
    }
    const chords = MOOD_CHORDS[this.selectedMood()] ?? MOOD_CHORDS['night'];
    const freqs = chords[this.chordStep % chords.length];
    this.chordStep += 1;

    const now = this.audioCtx.currentTime;
    const rate = this.playbackRate();
    const dur = 2.4 / rate;
    const pitchFactor = rate === 0.85 ? 0.94 : rate === 1.15 ? 1.07 : 1;

    freqs.forEach((freq, idx) => {
      if (!this.audioCtx || !this.masterGain) {
        return;
      }
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      const filter = this.audioCtx.createBiquadFilter();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq * pitchFactor, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(rate < 1 ? 650 : 1400, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.11 / freqs.length, now + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + dur + 0.05);
    });
  }

  private applyRainAudio(enable: boolean): void {
    if (!enable) {
      if (this.rainGain && this.audioCtx) {
        this.rainGain.gain.setTargetAtTime(0, this.audioCtx.currentTime, 0.12);
      }
      return;
    }
    this.ensureAudioContext();
    if (!this.audioCtx) {
      return;
    }
    if (!this.rainSource) {
      const size = this.audioCtx.sampleRate * 2;
      const buffer = this.audioCtx.createBuffer(1, size, this.audioCtx.sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0;
      for (let i = 0; i < size; i++) {
        b0 = 0.96 * b0 + (Math.random() * 2 - 1) * 0.04;
        data[i] = b0 * 0.85;
      }
      this.rainSource = this.audioCtx.createBufferSource();
      this.rainSource.buffer = buffer;
      this.rainSource.loop = true;
      const filter = this.audioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 950;
      this.rainGain = this.audioCtx.createGain();
      this.rainGain.gain.value = 0.001;
      this.rainSource.connect(filter);
      filter.connect(this.rainGain);
      this.rainGain.connect(this.audioCtx.destination);
      this.rainSource.start();
    }
    this.rainGain?.gain.setTargetAtTime(0.14, this.audioCtx.currentTime, 0.25);
  }

  private clearTimers(): void {
    this.stopAmbientSynthOnly();
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  private refreshListenerPresence(): void {
    const active = this.inLoungeView || this.isPlaying();
    if (active && this.activeListeners() === 0) {
      this.activeListeners.set(1);
    }

    if (active && !this.listenerTimer) {
      this.listenerTimer = setInterval(() => this.sendListenerPing(true), 20000);
    } else if (!active && this.listenerTimer) {
      clearInterval(this.listenerTimer);
      this.listenerTimer = null;
    }

    this.sendListenerPing(active);
  }

  private sendListenerPing(active: boolean): void {
    if (!this.musicApi?.pingListener) {
      this.activeListeners.set(active ? 1 : 0);
      return;
    }
    this.musicApi
      .pingListener(this.listenerClientId, active)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.activeListeners.set(res.active_listeners),
        error: () => this.activeListeners.set(active ? 1 : 0),
      });
  }

  private teardownAudioAndPlayer(): void {
    this.clearTimers();
    if (this.listenerTimer) {
      clearInterval(this.listenerTimer);
      this.listenerTimer = null;
    }
    if (this.orbitTimer) {
      clearInterval(this.orbitTimer);
      this.orbitTimer = null;
    }
    this.ytPlayer?.destroy();
    this.ytPlayer = null;
    this.rainSource?.stop();
    this.rainSource = null;
    if (this.audioCtx) {
      void this.audioCtx.close();
      this.audioCtx = null;
    }
  }
}

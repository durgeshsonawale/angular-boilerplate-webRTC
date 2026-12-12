import { isPlatformBrowser } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  PLATFORM_ID,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, map, of, switchMap, tap, timer } from 'rxjs';
import { MoodPreset, MusicTrack } from './models/solo-date.models';
import { MusicApiService } from './services/music-api.service';

const YT_STATE = {
  UNSTARTED: -1,
  ENDED: 0,
  PLAYING: 1,
  PAUSED: 2,
  BUFFERING: 3,
  CUED: 5,
} as const;

interface YtPlayerInstance {
  loadVideoById(videoId: string): void;
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  setPlaybackRate(rate: number): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  destroy(): void;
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

const DEFAULT_MOODS: MoodPreset[] = [
  { id: 'night', label: 'late night', bpm_label: '84 BPM', accent_a: '#a855f7', accent_b: '#38f9d7', default_query: 'late night chill synth lofi' },
  { id: 'main', label: 'main character', bpm_label: '112 BPM', accent_a: '#ff4818', accent_b: '#ffbe0b', default_query: 'confident indie pop groove' },
  { id: 'focus', label: 'soft focus', bpm_label: '76 BPM', accent_a: '#4361ee', accent_b: '#6ee7b7', default_query: 'deep focus ambient' },
  { id: 'rain', label: 'rainy heart', bpm_label: '70 BPM', accent_a: '#ff2e63', accent_b: '#64dfdf', default_query: 'moody soulful r&b lofi' },
  { id: 'euphoria', label: 'euphoria', bpm_label: '124 BPM', accent_a: '#38f9d7', accent_b: '#f15bb5', default_query: 'uplifting melodic house' },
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
  night: [[220, 261.63, 329.63, 392], [174.61, 220, 261.63, 329.63]],
  main: [[261.63, 329.63, 392, 493.88], [293.66, 349.23, 440, 523.25]],
  focus: [[196, 246.94, 293.66, 369.99], [164.81, 220, 246.94, 329.63]],
  rain: [[174.61, 207.65, 261.63, 311.13], [155.56, 196, 233.08, 293.66]],
  euphoria: [[293.66, 369.99, 440, 554.37], [329.63, 415.3, 493.88, 659.25]],
};

@Component({
  selector: 'app-solo-date',
  standalone: true,
  templateUrl: './solo-date.component.html',
  styleUrl: './solo-date.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SoloDateComponent implements OnInit, AfterViewInit {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly musicApi = inject(MusicApiService);

  private readonly vizCanvasRef = viewChild<ElementRef<HTMLCanvasElement>>('vizCanvas');
  private readonly ytHostRef = viewChild<ElementRef<HTMLDivElement>>('ytHost');

  protected readonly moods = signal<MoodPreset[]>(DEFAULT_MOODS);
  protected readonly genres = signal<string[]>(DEFAULT_GENRES);
  protected readonly selectedMood = signal<string>('night');
  protected readonly selectedGenre = signal<string>('all');
  protected readonly searchDraft = signal('');
  protected readonly dateNote = signal('no notifications · just candlelight, vinyl & warm synths');

  private readonly loadedTracks = signal<MusicTrack[]>(LOCAL_FALLBACK_TRACKS);
  private readonly fetchedQuery = signal('');
  protected readonly currentTrack = signal<MusicTrack>(LOCAL_FALLBACK_TRACKS[0]);
  protected readonly isLoading = signal(false);
  protected readonly dataSource = signal<'ytmusicapi' | 'fallback'>('fallback');

  protected readonly isPlaying = signal(false);
  protected readonly isBuffering = signal(false);
  protected readonly elapsedSeconds = signal(0);
  protected readonly liveDurationSeconds = signal(0);
  protected readonly playbackRate = signal<number>(1);
  protected readonly isRainOn = signal(false);
  protected readonly is8dOn = signal(false);

  private readonly tilt = signal({ rx: 0, ry: 0 });
  private readonly fetchTrigger$ = new Subject<{
    mood: string;
    genre: string;
    query: string;
    immediate: boolean;
  }>();

  protected readonly activeMood = computed(
    () => this.moods().find((m) => m.id === this.selectedMood()) ?? DEFAULT_MOODS[0]
  );

  protected readonly tracks = computed<MusicTrack[]>(() => {
    const list = this.loadedTracks();
    const draft = this.searchDraft().trim().toLowerCase();
    const fetched = this.fetchedQuery().trim().toLowerCase();
    if (!draft || draft === fetched) {
      return list;
    }
    const tokens = draft.split(/\s+/).filter(Boolean);
    return list.filter((track) => {
      const haystack = `${track.title} ${track.artist} ${track.genre} ${track.album ?? ''}`.toLowerCase();
      return tokens.every((tok) => haystack.includes(tok));
    });
  });

  protected readonly effectiveDurationSeconds = computed(() =>
    Math.max(1, this.liveDurationSeconds() || this.currentTrack().duration_seconds || 1)
  );

  protected readonly stageTiltTransform = computed(() => {
    const { rx, ry } = this.tilt();
    return `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
  });

  protected readonly spinDuration = computed(() => `${(4.5 / this.playbackRate()).toFixed(2)}s`);

  protected readonly progressPercent = computed(() => {
    const dur = this.effectiveDurationSeconds();
    return Math.min(100, Math.max(0, (this.elapsedSeconds() / dur) * 100));
  });

  private audioCtx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private pannerNode: StereoPannerNode | null = null;
  private rainGain: GainNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private chordTimer: ReturnType<typeof setInterval> | null = null;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private chordStep = 0;
  private vizRaf = 0;
  private orbitPhase = 0;

  private ytPlayer: YtPlayerInstance | null = null;
  private ytReady = false;
  private ytEmbedFailed = false;
  private loadedVideoId: string | null = null;
  private scrubHoldUntil = 0;
  private ytInitStartedAt = 0;
  private lastFallbackTickAt = 0;
  private endedHandledForVideo: string | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => this.teardownAudioAndPlayer());
    this.setupSearchPipeline();
  }

  ngOnInit(): void {
    this.musicApi
      .getMoods()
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

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    this.startVisualizer();
  }

  protected selectMood(moodId: string): void {
    this.selectedMood.set(moodId);
    this.elapsedSeconds.set(0);
    this.liveDurationSeconds.set(0);
    this.triggerFetch(true);
  }

  protected selectGenre(genre: string): void {
    this.selectedGenre.set(genre);
    this.elapsedSeconds.set(0);
    this.liveDurationSeconds.set(0);
    this.triggerFetch(true);
  }

  protected onSearchInput(event: Event): void {
    this.searchDraft.set((event.target as HTMLInputElement).value);
    this.triggerFetch(false);
  }

  protected onDateNoteInput(event: Event): void {
    this.dateNote.set((event.target as HTMLInputElement).value);
  }

  protected onSearchSubmit(event: Event): void {
    event.preventDefault();
    this.triggerFetch(true);
  }

  protected selectTrack(index: number): void {
    const list = this.tracks();
    if (index < 0 || index >= list.length) {
      return;
    }
    this.activateTrack(list[index], true);
  }

  protected togglePlay(): void {
    this.setPlaying(!this.isPlaying());
  }

  protected prevTrack(): void {
    const list = this.tracks();
    if (!list.length) {
      return;
    }
    const idx = list.findIndex((t) => t.video_id === this.currentTrack().video_id);
    const prevIdx = idx <= 0 ? list.length - 1 : idx - 1;
    this.activateTrack(list[prevIdx], this.isPlaying());
  }

  protected nextTrack(): void {
    const list = this.tracks();
    if (!list.length) {
      return;
    }
    const idx = list.findIndex((t) => t.video_id === this.currentTrack().video_id);
    const nextIdx = idx < 0 ? 0 : (idx + 1) % list.length;
    this.activateTrack(list[nextIdx], this.isPlaying());
  }

  protected onScrub(event: Event): void {
    const pct = Number((event.target as HTMLInputElement).value);
    const dur = this.effectiveDurationSeconds();
    const targetSec = Math.max(0, Math.min(dur, (pct / 100) * dur));
    this.elapsedSeconds.set(targetSec);
    this.scrubHoldUntil = performance.now() + 750;
    if (this.ytReady && this.ytPlayer && !this.ytEmbedFailed) {
      this.ytPlayer.seekTo(targetSec, true);
    }
  }

  protected setRate(rate: number): void {
    this.playbackRate.set(rate);
    if (this.ytReady && this.ytPlayer && !this.ytEmbedFailed) {
      this.ytPlayer.setPlaybackRate(rate);
    }
    if (this.isPlaying()) {
      this.restartChordTimer();
    }
  }

  protected toggleRain(): void {
    const next = !this.isRainOn();
    this.isRainOn.set(next);
    this.applyRainAudio(next);
  }

  protected toggle8d(): void {
    this.is8dOn.update((v) => !v);
  }

  protected onStagePointerMove(event: PointerEvent): void {
    const el = event.currentTarget as HTMLElement | null;
    if (!el) {
      return;
    }
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return;
    }
    const nx = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    this.tilt.set({ rx: -ny * 9, ry: nx * 11 });
  }

  protected onStagePointerLeave(): void {
    this.tilt.set({ rx: 0, ry: 0 });
  }

  protected formatDuration(totalSeconds: number): string {
    const safe = Math.max(0, Math.floor(totalSeconds));
    const mins = String(Math.floor(safe / 60)).padStart(2, '0');
    const secs = String(safe % 60).padStart(2, '0');
    return `${mins}:${secs}`;
  }

  private setupSearchPipeline(): void {
    this.fetchTrigger$
      .pipe(
        switchMap((req) => (req.immediate ? of(req) : timer(300).pipe(map(() => req)))),
        tap(() => this.isLoading.set(true)),
        switchMap((req) =>
          this.musicApi.getTracks(req.mood, req.genre, req.query).pipe(
            map((res) => ({ res, rawQuery: req.query })),
            catchError(() => of({ res: null, rawQuery: req.query }))
          )
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(({ res, rawQuery }) => {
        this.isLoading.set(false);
        if (!res) {
          this.dataSource.set('fallback');
          return;
        }
        this.dataSource.set(res.source);
        this.fetchedQuery.set(rawQuery);
        this.loadedTracks.set(res.tracks);
        if (res.tracks.length > 0 && !this.isPlaying()) {
          this.currentTrack.set(res.tracks[0]);
          this.elapsedSeconds.set(0);
          this.liveDurationSeconds.set(0);
        }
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

    // While YouTube IFrame API is still connecting on slow network, hold progress
    // rather than racing ahead of the actual audio stream.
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
      this.nextTrack();
    } else {
      this.elapsedSeconds.set(next);
    }
  }

  private syncFromYtPlayer(): void {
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
        this.nextTrack();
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

    // UNSTARTED (-1), BUFFERING (3), or CUED (5): freeze timeline until real playback resumes
    this.isBuffering.set(this.isPlaying());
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

    if (typeof document === 'undefined' || !this.ytHostRef()?.nativeElement) {
      this.ytEmbedFailed = true;
      this.isBuffering.set(false);
      this.startAmbientSynth();
      return;
    }

    const mountPlayer = () => {
      const host = this.ytHostRef()?.nativeElement;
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
                this.nextTrack();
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

  private startVisualizer(): void {
    const canvas = this.vizCanvasRef()?.nativeElement;
    if (!canvas) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    const bars = 64;
    let phase = 0;

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.floor(rect.width * dpr);
        const h = Math.floor(rect.height * dpr);
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, rect.width, rect.height);

        const playing = this.isPlaying();
        const rate = this.playbackRate();
        phase += playing ? 0.055 * rate : 0.014;

        if (this.is8dOn() && this.pannerNode && this.audioCtx) {
          this.orbitPhase += 0.025;
          this.pannerNode.pan.setValueAtTime(
            Math.sin(this.orbitPhase) * 0.85,
            this.audioCtx.currentTime
          );
        } else if (this.pannerNode && this.audioCtx) {
          this.pannerNode.pan.setValueAtTime(0, this.audioCtx.currentTime);
        }

        const mood = this.activeMood();
        const cx = rect.width / 2;
        const cy = rect.height / 2 - 20;
        const baseR = Math.min(rect.width, rect.height) * 0.28;

        for (let i = 0; i < bars; i++) {
          const ang = (i / bars) * Math.PI * 2;
          const amp = playing
            ? 12 + Math.abs(Math.sin(phase + i * 0.45) * Math.cos(phase * 0.6 - i * 0.2)) * 32
            : 4 + Math.sin(phase + i * 0.35) * 4;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(ang) * baseR, cy + Math.sin(ang) * baseR);
          ctx.lineTo(cx + Math.cos(ang) * (baseR + amp), cy + Math.sin(ang) * (baseR + amp));
          ctx.strokeStyle = i % 2 === 0 ? mood.accent_a : mood.accent_b;
          ctx.globalAlpha = playing ? 0.72 : 0.32;
          ctx.lineWidth = 2.5;
          ctx.lineCap = 'round';
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      this.vizRaf = window.requestAnimationFrame(draw);
    };

    draw();
  }

  private clearTimers(): void {
    this.stopAmbientSynthOnly();
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  private teardownAudioAndPlayer(): void {
    this.clearTimers();
    if (this.vizRaf) {
      window.cancelAnimationFrame(this.vizRaf);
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

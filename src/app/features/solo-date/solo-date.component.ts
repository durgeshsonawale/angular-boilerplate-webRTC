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
import { MusicTrack } from './models/solo-date.models';
import { SoloPlayerService } from './services/solo-player.service';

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
  protected readonly player = inject(SoloPlayerService);

  private readonly vizCanvasRef = viewChild<ElementRef<HTMLCanvasElement>>('vizCanvas');

  protected readonly moods = this.player.moods;
  protected readonly genres = this.player.genres;
  protected readonly selectedMood = this.player.selectedMood;
  protected readonly selectedGenre = this.player.selectedGenre;
  protected readonly searchDraft = this.player.searchDraft;
  protected readonly dateNote = this.player.dateNote;

  protected readonly tracks = this.player.tracks;
  protected readonly currentTrack = this.player.currentTrack;
  protected readonly isLoading = this.player.isLoading;
  protected readonly isPlaying = this.player.isPlaying;
  protected readonly isBuffering = this.player.isBuffering;
  protected readonly elapsedSeconds = this.player.elapsedSeconds;
  protected readonly effectiveDurationSeconds = this.player.effectiveDurationSeconds;
  protected readonly playbackRate = this.player.playbackRate;
  protected readonly isRainOn = this.player.isRainOn;
  protected readonly is8dOn = this.player.is8dOn;
  protected readonly isLoopOn = this.player.isLoopOn;
  protected readonly isShuffleOn = this.player.isShuffleOn;
  protected readonly activeListeners = this.player.activeListeners;
  protected readonly likedTracks = this.player.likedTracks;
  protected readonly likedIds = this.player.likedIds;
  protected readonly likedCount = computed(() => this.likedTracks().length);
  protected readonly isCurrentLiked = computed(() =>
    this.likedIds().has(this.currentTrack().video_id)
  );

  protected readonly activeMood = this.player.activeMood;
  protected readonly spinDuration = this.player.spinDuration;
  protected readonly progressPercent = this.player.progressPercent;

  private readonly tilt = signal({ rx: 0, ry: 0 });
  protected readonly stageTiltTransform = computed(() => {
    const { rx, ry } = this.tilt();
    return `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
  });

  private vizRaf = 0;

  constructor() {
    // Only stop the view's canvas animation loop on route leave; audio & YT player persist.
    this.destroyRef.onDestroy(() => {
      this.player.setLoungeViewActive(false);
      if (this.vizRaf) {
        window.cancelAnimationFrame(this.vizRaf);
        this.vizRaf = 0;
      }
    });
  }

  ngOnInit(): void {
    this.player.ensureInitialized();
    this.player.setLoungeViewActive(true);
  }

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    this.startVisualizer();
  }

  protected selectMood(moodId: string): void {
    this.player.selectMood(moodId);
  }

  protected selectGenre(genre: string): void {
    this.player.selectGenre(genre);
  }

  protected onSearchInput(event: Event): void {
    this.player.setSearchDraft((event.target as HTMLInputElement).value);
  }

  protected onDateNoteInput(event: Event): void {
    this.player.setDateNote((event.target as HTMLInputElement).value);
  }

  protected onSearchSubmit(event: Event): void {
    event.preventDefault();
    this.player.submitSearch();
  }

  protected selectTrack(index: number): void {
    this.player.selectTrack(index);
  }

  protected togglePlay(): void {
    this.player.togglePlay();
  }

  protected prevTrack(): void {
    this.player.prevTrack();
  }

  protected nextTrack(): void {
    this.player.nextTrack();
  }

  protected onScrub(event: Event): void {
    const pct = Number((event.target as HTMLInputElement).value);
    this.player.scrubToPercent(pct);
  }

  protected setRate(rate: number): void {
    this.player.setRate(rate);
  }

  protected toggleRain(): void {
    this.player.toggleRain();
  }

  protected toggle8d(): void {
    this.player.toggle8d();
  }

  protected toggleLoop(): void {
    this.player.toggleLoop();
  }

  protected toggleShuffle(): void {
    this.player.toggleShuffle();
  }

  protected toggleLike(track: MusicTrack): void {
    this.player.toggleLike(track);
  }

  protected isLiked(videoId: string): boolean {
    return this.likedIds().has(videoId);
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
}

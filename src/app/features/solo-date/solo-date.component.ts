import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  NgZone,
  OnInit,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { MusicTrack } from './models/solo-date.models';
import { SoloJamService } from './services/solo-jam.service';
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
  private readonly documentRef = inject(DOCUMENT);
  private readonly ngZone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute, { optional: true });
  protected readonly player = inject(SoloPlayerService);
  protected readonly jam = inject(SoloJamService);

  private readonly vizCanvasRef = viewChild<ElementRef<HTMLCanvasElement>>('vizCanvas');
  private readonly likedChipRef = viewChild<ElementRef<HTMLButtonElement>>('likedChip');
  private readonly duoGazeStageRef = viewChild<ElementRef<HTMLElement>>('duoGazeStage');
  private readonly duoGazeCanvasRef = viewChild<ElementRef<HTMLCanvasElement>>('duoGazeCanvas');
  private readonly duoTravelSongRef = viewChild<ElementRef<HTMLElement>>('duoTravelSong');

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

  protected readonly duoPhase = this.jam.phase;
  protected readonly duoLive = this.jam.isLive;
  protected readonly jamCode = this.jam.jamCode;
  protected readonly jamError = this.jam.jamError;
  protected readonly jamBusy = this.jam.isBusy;
  protected readonly jamSummary = this.jam.jamSummary;
  protected readonly partner = this.jam.partner;
  protected readonly latencyMs = this.jam.latencyMs;
  protected readonly lastDjLabel = this.jam.lastDjLabel;
  protected readonly whispers = this.jam.whispers;
  protected readonly reactions = this.jam.reactions;
  protected readonly micOn = this.jam.micOn;
  protected readonly duckOn = this.jam.duckOn;
  protected readonly meSpeaking = this.jam.meSpeaking;
  protected readonly partnerSpeaking = this.jam.partnerSpeaking;
  protected readonly myName = this.jam.myName;
  protected readonly myInitials = this.jam.myInitials;
  protected readonly inviteCopied = signal(false);
  protected readonly joinCodeDraft = signal('');
  protected readonly whisperDraft = signal('');
  protected readonly quickReactions = ['🫶', '🌙', '🔥', '🥹', '✨'];
  protected readonly likedTracks = this.player.likedTracks;
  protected readonly likedIds = this.player.likedIds;
  protected readonly likedCount = computed(() => this.likedTracks().length);
  protected readonly isCurrentLiked = computed(() =>
    this.likedIds().has(this.currentTrack().video_id)
  );
  protected readonly isLikedCatching = signal(false);

  protected readonly playlists = this.player.playlists;
  protected readonly selectedPlaylistId = this.player.selectedPlaylistId;
  protected readonly activePlaylist = this.player.activePlaylist;
  protected readonly savedPlaylistTrackIds = this.player.savedPlaylistTrackIds;
  protected readonly playlistModalOpen = signal(false);
  protected readonly playlistTargetTrack = signal<MusicTrack | null>(null);
  protected readonly newPlaylistName = signal('');
  protected readonly newPlaylistEmoji = signal('🌙');
  protected readonly playlistEmojis = ['🌙', '🎧', '✨', '🔥', '💜', '☔'];
  protected readonly isCurrentInPlaylist = computed(() =>
    this.savedPlaylistTrackIds().has(this.currentTrack().video_id)
  );

  protected readonly mobilePane = signal<'deck' | 'queue'>('deck');
  protected readonly trackCountBadge = computed(() =>
    String(this.tracks().length).padStart(2, '0')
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
  private duoStreamRaf = 0;
  private catchTimer: ReturnType<typeof setTimeout> | null = null;
  private copyTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly flyingNodes = new Set<HTMLElement>();

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      const handleKeydown = (event: KeyboardEvent) => {
        if (event.key !== 'Escape') {
          return;
        }
        if (this.playlistModalOpen()) {
          this.closePlaylistModal();
          return;
        }
        if (this.duoPhase() === 'invite') {
          this.closeDuo();
        }
      };
      this.documentRef.addEventListener('keydown', handleKeydown);
      this.destroyRef.onDestroy(() => {
        this.documentRef.removeEventListener('keydown', handleKeydown);
      });
    }

    effect(() => {
      if (!isPlatformBrowser(this.platformId)) {
        return;
      }
      const isLive = this.duoLive();
      const canvas = this.duoGazeCanvasRef()?.nativeElement;
      const stage = this.duoGazeStageRef()?.nativeElement ?? null;
      if (!isLive || !canvas) {
        this.stopDuoStreamVisualizer();
        return;
      }
      untracked(() => this.startDuoStreamVisualizer(canvas, stage));
    });

    // Only stop the view's canvas animation loop and active particles on route leave.
    this.destroyRef.onDestroy(() => {
      this.player.setLoungeViewActive(false);
      if (this.vizRaf) {
        window.cancelAnimationFrame(this.vizRaf);
        this.vizRaf = 0;
      }
      this.stopDuoStreamVisualizer();
      if (this.catchTimer) {
        clearTimeout(this.catchTimer);
        this.catchTimer = null;
      }
      if (this.copyTimer) {
        clearTimeout(this.copyTimer);
        this.copyTimer = null;
      }
      for (const node of this.flyingNodes) {
        node.remove();
      }
      this.flyingNodes.clear();
    });
  }

  ngOnInit(): void {
    this.player.ensureInitialized();
    this.player.setLoungeViewActive(true);
    const jamParam = this.route?.snapshot.queryParamMap.get('jam')?.trim();
    if (jamParam && this.jam.phase() === 'off') {
      void this.jam.inspectCodeForGate(jamParam);
    }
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

  protected toggleDuoDrawer(): void {
    this.jam.toggleInviteDrawer();
  }

  protected openDuoModal(): void {
    void this.jam.openInviteFlow();
  }

  protected onDuoModalBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.closeDuo();
    }
  }

  protected setMobilePane(pane: 'deck' | 'queue'): void {
    this.mobilePane.set(pane);
  }

  protected copyInviteLink(): void {
    const url = this.jam.inviteUrl();
    if (!url || !isPlatformBrowser(this.platformId)) {
      return;
    }
    void navigator.clipboard?.writeText(url).catch(() => undefined);
    this.inviteCopied.set(true);
    if (this.copyTimer) {
      clearTimeout(this.copyTimer);
    }
    this.copyTimer = setTimeout(() => {
      this.inviteCopied.set(false);
      this.copyTimer = null;
    }, 1600);
  }

  protected onJoinCodeInput(event: Event): void {
    this.joinCodeDraft.set((event.target as HTMLInputElement).value);
  }

  protected onJoinCodeSubmit(event: Event): void {
    event.preventDefault();
    const code = this.joinCodeDraft().trim();
    if (!code) {
      return;
    }
    void this.jam.inspectCodeForGate(code);
  }

  protected unlockDuo(): void {
    this.jam.unlockAndJoin();
  }

  protected closeDuo(): void {
    this.jam.closeDuo();
  }

  protected toggleMic(): void {
    void this.jam.toggleMic();
  }

  protected toggleDuck(): void {
    this.jam.toggleDuck();
  }

  protected sendDuoReaction(emoji: string): void {
    this.jam.sendReaction(emoji);
  }

  protected onWhisperInput(event: Event): void {
    this.whisperDraft.set((event.target as HTMLInputElement).value);
  }

  protected onWhisperSubmit(event: Event): void {
    event.preventDefault();
    const text = this.whisperDraft().trim();
    if (!text) {
      return;
    }
    this.jam.sendWhisper(text);
    this.whisperDraft.set('');
  }

  protected toggleLike(track: MusicTrack, event?: Event): void {
    const willLike = !this.isLiked(track.video_id);
    this.player.toggleLike(track);
    if (willLike) {
      this.launchFlyToLikedAnimation((event?.currentTarget as HTMLElement | null) ?? null);
    }
  }

  protected isLiked(videoId: string): boolean {
    return this.likedIds().has(videoId);
  }

  protected selectPlaylist(playlistId: string): void {
    this.player.selectPlaylist(playlistId);
  }

  protected openPlaylistModal(track: MusicTrack | null = null): void {
    this.playlistTargetTrack.set(track);
    this.newPlaylistName.set('');
    this.playlistModalOpen.set(true);
  }

  protected closePlaylistModal(): void {
    this.playlistModalOpen.set(false);
    this.playlistTargetTrack.set(null);
  }

  protected onPlaylistModalBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.closePlaylistModal();
    }
  }

  protected onNewPlaylistNameInput(event: Event): void {
    this.newPlaylistName.set((event.target as HTMLInputElement).value);
  }

  protected selectPlaylistEmoji(emoji: string): void {
    this.newPlaylistEmoji.set(emoji);
  }

  protected async onCreatePlaylistSubmit(event: Event): Promise<void> {
    event.preventDefault();
    const name = this.newPlaylistName().trim();
    if (!name) {
      return;
    }
    const targetTrack = this.playlistTargetTrack();
    const created = await this.player.createPlaylist(
      name,
      this.newPlaylistEmoji(),
      targetTrack
    );
    if (!created) {
      return;
    }
    this.newPlaylistName.set('');
    if (!targetTrack) {
      this.player.selectPlaylist(created.id);
    }
    this.closePlaylistModal();
  }

  protected toggleTrackInPlaylist(playlistId: string, track: MusicTrack): void {
    this.player.toggleTrackInPlaylist(playlistId, track);
  }

  protected removeTrackFromActivePlaylist(videoId: string): void {
    const active = this.activePlaylist();
    if (!active) {
      return;
    }
    this.player.removeTrackFromPlaylist(active.id, videoId);
  }

  protected deleteActivePlaylist(): void {
    const active = this.activePlaylist();
    if (!active) {
      return;
    }
    this.player.deletePlaylist(active.id);
  }

  protected isTrackInAnyPlaylist(videoId: string): boolean {
    return this.savedPlaylistTrackIds().has(videoId);
  }

  protected isTrackInPlaylist(playlistId: string, videoId: string): boolean {
    return this.player.isTrackInPlaylist(playlistId, videoId);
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

    this.ngZone.runOutsideAngular(() => {
      draw();
    });
  }

  private stopDuoStreamVisualizer(): void {
    if (this.duoStreamRaf) {
      window.cancelAnimationFrame(this.duoStreamRaf);
      this.duoStreamRaf = 0;
    }
  }

  private startDuoStreamVisualizer(
    canvas: HTMLCanvasElement,
    stageEl: HTMLElement | null
  ): void {
    this.stopDuoStreamVisualizer();
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    const leftPupil = stageEl?.querySelector<SVGGElement>('.gaze-pupil--left') ?? null;
    const rightPupil = stageEl?.querySelector<SVGGElement>('.gaze-pupil--right') ?? null;
    const noteSymbols = ['♪', '♫', '✦', '♬'];
    const particles = Array.from({ length: 14 }, (_, idx) => ({
      offset: idx / 14,
      speed: 0.0021 + (idx % 4) * 0.00055,
      amp: (idx % 2 === 0 ? 1 : -1) * (6 + (idx % 5) * 3.5),
      size: 9 + (idx % 3) * 2.5,
      glyph: noteSymbols[idx % noteSymbols.length],
      tone: idx % 2 === 0 ? 'pink' : 'cyan',
    }));

    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let phase = 0;

    const renderFrame = (advance: boolean) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const w = rect.width;
        const h = rect.height;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const bw = Math.floor(w * dpr);
        const bh = Math.floor(h * dpr);
        if (canvas.width !== bw || canvas.height !== bh) {
          canvas.width = bw;
          canvas.height = bh;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        const playing = this.isPlaying();
        const rate = this.playbackRate();
        if (advance) {
          phase += playing ? 0.042 * rate : 0.014;
        }

        const startX = 4;
        const endX = w - 4;
        const cy = h * 0.56;
        const span = endX - startX;
        const waveAmp = playing ? Math.min(h * 0.19, 26) : Math.min(h * 0.08, 10);

        const curvePoint = (u: number, phaseOffset: number, ampScale: number) => {
          const x = startX + span * u;
          const envelope = Math.sin(u * Math.PI);
          const wave =
            Math.sin(u * Math.PI * 3.2 - phase * 1.45 + phaseOffset) *
              waveAmp *
              ampScale *
              envelope +
            Math.cos(u * Math.PI * 1.6 + phase * 0.75) * waveAmp * 0.35 * envelope;
          return { x, y: cy + wave };
        };

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        const layers = [
          { offset: 0, amp: 1, width: 10, alpha: playing ? 0.14 : 0.07 },
          { offset: 0.45, amp: 0.72, width: 3.4, alpha: playing ? 0.45 : 0.24 },
          { offset: 0.9, amp: 0.42, width: 1.8, alpha: playing ? 0.85 : 0.45 },
        ];
        for (const layer of layers) {
          const grad = ctx.createLinearGradient(startX, cy, endX, cy);
          grad.addColorStop(0, '#ff2e63');
          grad.addColorStop(0.5, '#a855f7');
          grad.addColorStop(1, '#38f9d7');
          ctx.beginPath();
          for (let s = 0; s <= 40; s++) {
            const pt = curvePoint(s / 40, layer.offset, layer.amp);
            if (s === 0) {
              ctx.moveTo(pt.x, pt.y);
            } else {
              ctx.lineTo(pt.x, pt.y);
            }
          }
          ctx.strokeStyle = grad;
          ctx.globalAlpha = layer.alpha;
          ctx.lineWidth = layer.width;
          ctx.lineCap = 'round';
          ctx.stroke();
        }

        const dir = playing ? Math.sin(phase * 0.32) : 0;
        const orbU = playing ? 0.5 + dir * 0.38 : 0.5;
        const orbPt = curvePoint(orbU, 0.25, 0.85);

        const travelPill = this.duoTravelSongRef()?.nativeElement;
        if (travelPill) {
          const pillW = Math.min(Math.max(122, w * 0.62), 210);
          const halfW = pillW / 2;
          const clampedX = Math.max(halfW, Math.min(w - halfW, orbPt.x));
          const clampedY = Math.max(22, Math.min(h - 24, orbPt.y - 26));
          travelPill.style.width = `${pillW}px`;
          travelPill.style.transform = `translate3d(${clampedX - halfW}px, ${clampedY}px, 0)`;
        }

        if (leftPupil && rightPupil) {
          const lookShift = (orbU - 0.5) * 1.4;
          const verticalShift = (orbPt.y - cy) * 0.04;
          leftPupil.setAttribute(
            'transform',
            `translate(${(0.8 + lookShift).toFixed(2)}, ${verticalShift.toFixed(2)})`
          );
          rightPupil.setAttribute(
            'transform',
            `translate(${(-0.8 + lookShift).toFixed(2)}, ${verticalShift.toFixed(2)})`
          );
        }

        for (const p of particles) {
          if (advance) {
            p.offset = (p.offset + p.speed * (playing ? 1.55 * rate : 0.45)) % 1;
          }
          const pt = curvePoint(p.offset, 0.5, 0.65);
          const fade = Math.sin(p.offset * Math.PI);
          const yOffset = p.amp * fade * (playing ? 1 : 0.4);
          ctx.globalAlpha = fade * (playing ? 0.88 : 0.35);
          ctx.fillStyle = p.tone === 'pink' ? '#ff70a0' : '#7efce7';
          ctx.font = `700 ${p.size}px system-ui, sans-serif`;
          ctx.fillText(p.glyph, pt.x - 4, pt.y + yOffset);
        }

        const glow = ctx.createRadialGradient(orbPt.x, orbPt.y, 1, orbPt.x, orbPt.y, 20);
        glow.addColorStop(0, '#ffffff');
        glow.addColorStop(0.35, dir >= 0 ? '#38f9d7' : '#ff2e63');
        glow.addColorStop(1, 'transparent');
        ctx.globalAlpha = playing ? 0.95 : 0.5;
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(orbPt.x, orbPt.y, 20, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 1;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(orbPt.x, orbPt.y, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (advance) {
        this.duoStreamRaf = window.requestAnimationFrame(() => renderFrame(true));
      }
    };

    this.ngZone.runOutsideAngular(() => {
      renderFrame(!prefersReduced);
    });
  }

  private launchFlyToLikedAnimation(sourceEl: HTMLElement | null): void {
    const targetEl = this.likedChipRef()?.nativeElement;
    if (!isPlatformBrowser(this.platformId) || typeof document === 'undefined' || !targetEl) {
      return;
    }

    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fromRect = sourceEl?.getBoundingClientRect();
    const toRect = targetEl.getBoundingClientRect();

    if (
      prefersReduced ||
      !fromRect ||
      !fromRect.width ||
      !toRect.width ||
      typeof HTMLElement.prototype.animate !== 'function'
    ) {
      this.pulseLikedChip();
      return;
    }

    const sx = fromRect.left + fromRect.width / 2;
    const sy = fromRect.top + fromRect.height / 2;
    const ex = toRect.left + 16;
    const ey = toRect.top + toRect.height / 2;
    const lift = Math.max(44, Math.min(110, Math.hypot(ex - sx, ey - sy) * 0.34));
    const cx = (sx + ex) / 2;
    const cy = Math.min(sy, ey) - lift;

    const bezierPoint = (t: number) => {
      const u = 1 - t;
      return {
        x: u * u * sx + 2 * u * t * cx + t * t * ex,
        y: u * u * sy + 2 * u * t * cy + t * t * ey,
      };
    };

    const p1 = bezierPoint(0.32);
    const p2 = bezierPoint(0.68);

    const flyer = document.createElement('span');
    flyer.className = 'fly-heart';
    flyer.setAttribute('aria-hidden', 'true');
    flyer.innerHTML =
      '<svg viewBox="0 0 24 24"><path d="M12 20.4l-1.35-1.23C5.4 14.4 2 11.32 2 7.5 2 4.42 4.42 2 7.5 2c1.74 0 3.41.81 4.5 2.09C13.09 2.81 14.76 2 16.5 2 19.58 2 22 4.42 22 7.5c0 3.82-3.4 6.9-8.65 11.68z"/></svg>';
    document.body.appendChild(flyer);
    this.flyingNodes.add(flyer);

    const heartAnim = flyer.animate(
      [
        {
          transform: `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -50%) scale(0.95) rotate(-8deg)`,
          opacity: 1,
        },
        {
          transform: `translate3d(${p1.x}px, ${p1.y}px, 0) translate(-50%, -50%) scale(1.45) rotate(8deg)`,
          opacity: 1,
          offset: 0.35,
        },
        {
          transform: `translate3d(${p2.x}px, ${p2.y}px, 0) translate(-50%, -50%) scale(1.1) rotate(-5deg)`,
          opacity: 0.95,
          offset: 0.72,
        },
        {
          transform: `translate3d(${ex}px, ${ey}px, 0) translate(-50%, -50%) scale(0.42) rotate(0deg)`,
          opacity: 0.12,
        },
      ],
      { duration: 540, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
    );

    [45, 90, 135].forEach((delay, idx) => {
      const spark = document.createElement('span');
      spark.className = `fly-spark fly-spark--${idx % 2 === 0 ? 'pink' : 'cyan'}`;
      spark.setAttribute('aria-hidden', 'true');
      document.body.appendChild(spark);
      this.flyingNodes.add(spark);

      const sparkAnim = spark.animate(
        [
          { transform: `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -50%) scale(1)`, opacity: 0.9 },
          {
            transform: `translate3d(${p1.x}px, ${p1.y}px, 0) translate(-50%, -50%) scale(1.25)`,
            opacity: 0.85,
            offset: 0.36,
          },
          {
            transform: `translate3d(${p2.x}px, ${p2.y}px, 0) translate(-50%, -50%) scale(0.8)`,
            opacity: 0.65,
            offset: 0.72,
          },
          { transform: `translate3d(${ex}px, ${ey}px, 0) translate(-50%, -50%) scale(0.2)`, opacity: 0 },
        ],
        { duration: 480, delay, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
      );
      sparkAnim.onfinish = () => {
        spark.remove();
        this.flyingNodes.delete(spark);
      };
    });

    heartAnim.onfinish = () => {
      flyer.remove();
      this.flyingNodes.delete(flyer);
      this.pulseLikedChip();
    };
  }

  private pulseLikedChip(): void {
    if (this.catchTimer) {
      clearTimeout(this.catchTimer);
    }
    this.isLikedCatching.set(false);
    window.requestAnimationFrame(() => {
      this.isLikedCatching.set(true);
      this.catchTimer = setTimeout(() => {
        this.isLikedCatching.set(false);
        this.catchTimer = null;
      }, 480);
    });
  }
}

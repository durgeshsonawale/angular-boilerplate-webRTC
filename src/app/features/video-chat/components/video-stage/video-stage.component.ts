import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { CallStatus } from '../../models/video-chat.models';

const PRESET_VIBES = ['late night', 'coding', 'lofi', 'gaming', 'design'];

@Component({
  selector: 'app-video-stage',
  templateUrl: './video-stage.component.html',
  styleUrl: './video-stage.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VideoStageComponent {
  readonly callStatus = input.required<CallStatus>();
  readonly callElapsedSeconds = input<number>(0);
  readonly localStream = input<MediaStream | null>(null);
  readonly remoteStream = input<MediaStream | null>(null);
  readonly isAudioEnabled = input<boolean>(true);
  readonly isVideoEnabled = input<boolean>(true);
  readonly mediaError = input<string | null>(null);
  readonly interests = input<readonly string[]>([]);
  readonly sharedInterests = input<readonly string[]>([]);
  readonly isInSession = input<boolean>(false);

  readonly requestCamera = output<void>();
  readonly startOrNext = output<void>();
  readonly stopChat = output<void>();
  readonly toggleAudio = output<void>();
  readonly toggleVideo = output<void>();
  readonly toggleInterest = output<string>();
  readonly addInterest = output<string>();
  readonly removeInterest = output<string>();

  private readonly localVideoRef = viewChild<ElementRef<HTMLVideoElement>>('localVideo');
  private readonly remoteVideoRef = viewChild<ElementRef<HTMLVideoElement>>('remoteVideo');

  protected readonly vibeDraft = signal('');

  protected readonly statusLabel = computed(() => {
    switch (this.callStatus()) {
      case 'idle':
        return 'ready';
      case 'searching':
        return 'scanning...';
      case 'connected': {
        const sec = this.callElapsedSeconds();
        const mins = String(Math.floor(sec / 60)).padStart(2, '0');
        const rem = String(sec % 60).padStart(2, '0');
        return `live · ${mins}:${rem}`;
      }
      case 'disconnected':
        return 'ended';
    }
  });

  protected readonly primaryActionLabel = computed(() => {
    switch (this.callStatus()) {
      case 'idle':
      case 'disconnected':
        return 'start vibe';
      case 'searching':
        return 'scanning...';
      case 'connected':
        return 'next →';
    }
  });

  protected readonly visibleVibes = computed(() => {
    const merged = [...new Set([...this.interests(), ...PRESET_VIBES])];
    return merged.slice(0, 6);
  });

  protected readonly showLocalVideo = computed(
    () => this.localStream() !== null && this.isVideoEnabled()
  );

  constructor() {
    effect(() => {
      const videoEl = this.localVideoRef()?.nativeElement;
      const stream = this.localStream();
      if (videoEl) {
        videoEl.muted = true;
        if (videoEl.srcObject !== stream) {
          videoEl.srcObject = stream;
        }
      }
    });

    effect(() => {
      const videoEl = this.remoteVideoRef()?.nativeElement;
      const stream = this.remoteStream();
      if (videoEl && videoEl.srcObject !== stream) {
        videoEl.srcObject = stream;
      }
    });
  }

  protected isSelectedVibe(tag: string): boolean {
    return this.interests().includes(tag);
  }

  protected onVibeInput(event: Event): void {
    this.vibeDraft.set((event.target as HTMLInputElement).value);
  }

  protected onSubmitVibe(event: Event): void {
    event.preventDefault();
    const cleaned = this.vibeDraft().trim();
    if (!cleaned) {
      return;
    }
    this.addInterest.emit(cleaned);
    this.vibeDraft.set('');
  }
}

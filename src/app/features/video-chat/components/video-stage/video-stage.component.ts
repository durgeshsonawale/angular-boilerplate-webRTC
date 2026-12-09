import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  output,
  viewChild,
} from '@angular/core';
import { CallStatus } from '../../models/video-chat.models';

@Component({
  selector: 'app-video-stage',
  templateUrl: './video-stage.component.html',
  styleUrl: './video-stage.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VideoStageComponent {
  readonly callStatus = input.required<CallStatus>();
  readonly localStream = input<MediaStream | null>(null);
  readonly remoteStream = input<MediaStream | null>(null);
  readonly isAudioEnabled = input<boolean>(true);
  readonly isVideoEnabled = input<boolean>(true);
  readonly mediaError = input<string | null>(null);
  readonly sharedInterests = input<readonly string[]>([]);

  readonly requestCamera = output<void>();

  private readonly localVideoRef = viewChild<ElementRef<HTMLVideoElement>>('localVideo');
  private readonly remoteVideoRef = viewChild<ElementRef<HTMLVideoElement>>('remoteVideo');

  protected readonly statusLabel = computed(() => {
    switch (this.callStatus()) {
      case 'idle':
        return 'Ready to connect';
      case 'searching':
        return 'Searching for a stranger...';
      case 'connected':
        return 'Connected · P2P';
      case 'disconnected':
        return 'Chat ended';
    }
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

  protected onRequestCamera(): void {
    this.requestCamera.emit();
  }
}

import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  viewChild,
} from '@angular/core';

@Component({
  selector: 'app-peer-tile',
  templateUrl: './peer-tile.component.html',
  styleUrl: './peer-tile.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PeerTileComponent {
  readonly name = input.required<string>();
  readonly initials = input.required<string>();
  readonly stream = input<MediaStream | null>(null);
  readonly isLocal = input<boolean>(false);
  readonly isHost = input<boolean>(false);
  readonly isMuted = input<boolean>(false);
  readonly isCameraOn = input<boolean>(true);
  readonly isHandRaised = input<boolean>(false);
  readonly isScreenSharing = input<boolean>(false);

  private readonly videoRef = viewChild<ElementRef<HTMLVideoElement>>('videoEl');

  protected readonly showVideo = computed(
    () => this.stream() !== null && (this.isCameraOn() || this.isScreenSharing())
  );

  constructor() {
    effect(() => {
      const video = this.videoRef()?.nativeElement;
      const mediaStream = this.stream();
      if (video) {
        video.muted = this.isLocal();
        if (video.srcObject !== mediaStream) {
          video.srcObject = mediaStream;
        }
      }
    });
  }
}

import { Injectable, OnDestroy, signal } from '@angular/core';

export type MediaPermissionState = 'prompt' | 'ready' | 'error';

/**
 * Manages local browser camera and microphone preview via MediaDevices API.
 */
@Injectable()
export class LocalMediaService implements OnDestroy {
  readonly stream = signal<MediaStream | null>(null);
  readonly isAudioEnabled = signal(true);
  readonly isVideoEnabled = signal(true);
  readonly permissionState = signal<MediaPermissionState>('prompt');
  readonly errorMessage = signal<string | null>(null);

  async startPreview(): Promise<void> {
    if (this.stream()) {
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.permissionState.set('error');
      this.errorMessage.set('Camera and microphone APIs are unavailable in this browser context.');
      return;
    }

    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'user',
        },
        audio: true,
      });

      this.stream.set(mediaStream);
      this.isAudioEnabled.set(true);
      this.isVideoEnabled.set(true);
      this.permissionState.set('ready');
      this.errorMessage.set(null);
    } catch (error: unknown) {
      this.permissionState.set('error');
      this.errorMessage.set(this.formatMediaError(error));
    }
  }

  toggleAudio(): void {
    const currentStream = this.stream();
    const nextState = !this.isAudioEnabled();
    if (currentStream) {
      for (const track of currentStream.getAudioTracks()) {
        track.enabled = nextState;
      }
    }
    this.isAudioEnabled.set(nextState);
  }

  toggleVideo(): void {
    const currentStream = this.stream();
    const nextState = !this.isVideoEnabled();
    if (currentStream) {
      for (const track of currentStream.getVideoTracks()) {
        track.enabled = nextState;
      }
    }
    this.isVideoEnabled.set(nextState);
  }

  stopPreview(): void {
    const currentStream = this.stream();
    if (currentStream) {
      for (const track of currentStream.getTracks()) {
        track.stop();
      }
    }
    this.stream.set(null);
    this.permissionState.set('prompt');
  }

  ngOnDestroy(): void {
    this.stopPreview();
  }

  private formatMediaError(error: unknown): string {
    if (error instanceof DOMException) {
      switch (error.name) {
        case 'NotAllowedError':
        case 'PermissionDeniedError':
          return 'Camera or microphone permission was denied. Allow access in your browser settings to stream.';
        case 'NotFoundError':
        case 'DevicesNotFoundError':
          return 'No camera or microphone was detected on this device.';
        case 'NotReadableError':
        case 'TrackStartError':
          return 'Your camera or microphone is already in use by another application.';
        default:
          return `Unable to access media devices (${error.name}).`;
      }
    }
    return 'Unable to access camera and microphone.';
  }
}

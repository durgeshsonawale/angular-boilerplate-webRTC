import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { PresenceStateService } from '../../core/services/presence-state.service';
import { ChatPanelComponent } from './components/chat-panel/chat-panel.component';
import { VideoStageComponent } from './components/video-stage/video-stage.component';
import {
  CallStatus,
  ChatMessage,
  ChatSender,
  ServerSignalingMessage,
} from './models/video-chat.models';
import { LocalMediaService } from './services/local-media.service';
import { SignalingService } from './services/signaling.service';
import { WebRtcPeerService } from './services/webrtc-peer.service';

@Component({
  selector: 'app-video-chat',
  imports: [VideoStageComponent, ChatPanelComponent],
  providers: [LocalMediaService, SignalingService, WebRtcPeerService],
  templateUrl: './video-chat.component.html',
  styleUrl: './video-chat.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:keydown.escape)': 'onEscapePress()',
  },
})
export class VideoChatComponent implements OnInit {
  /** Optional query parameter `?tags=tech,music` bound via withComponentInputBinding(). */
  readonly tags = input<string>();
  /** Optional room invite query param `/?room=rm-xxxx` forwarded to Topic Rooms. */
  readonly room = input<string>();

  private readonly router = inject(Router);
  private readonly presence = inject(PresenceStateService);
  private readonly localMedia = inject(LocalMediaService);
  private readonly signaling = inject(SignalingService);
  private readonly webRtc = inject(WebRtcPeerService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly callStatus = signal<CallStatus>('idle');
  protected readonly callElapsedSeconds = signal(0);
  protected readonly messages = signal<ChatMessage[]>([]);
  protected readonly interests = signal<string[]>([]);
  protected readonly sharedInterests = signal<string[]>([]);

  protected readonly localStream = this.localMedia.stream;
  protected readonly remoteStream = this.webRtc.remoteStream;
  protected readonly isAudioEnabled = this.localMedia.isAudioEnabled;
  protected readonly isVideoEnabled = this.localMedia.isVideoEnabled;
  protected readonly mediaError = this.localMedia.errorMessage;
  protected readonly isInSession = computed(
    () => this.callStatus() === 'searching' || this.callStatus() === 'connected'
  );

  private messageCounter = 0;
  private timerId: ReturnType<typeof setInterval> | null = null;

  constructor() {
    effect(() => {
      const roomId = this.room()?.trim();
      if (roomId) {
        void this.router.navigate(['/rooms'], {
          queryParams: { room: roomId },
          replaceUrl: true,
        });
      }
    });

    effect(() => {
      const rawTags = this.tags();
      if (!rawTags) {
        return;
      }
      const parsed = rawTags
        .split(',')
        .map((tag) => tag.trim().toLowerCase())
        .filter((tag) => tag.length > 0);
      if (parsed.length > 0) {
        this.interests.set([...new Set(parsed)].slice(0, 8));
      }
    });

    effect(() => {
      const stream = this.localStream();
      if (stream && this.callStatus() === 'connected') {
        void this.webRtc.attachLocalStream(stream);
      }
    });

    effect(() => {
      if (this.webRtc.peerConnectionState() === 'failed' && this.callStatus() === 'connected') {
        this.messages.update((prev) => [
          ...prev,
          this.createMessage(
            'system',
            'p2p connection failed — a TURN server may be needed on this network.'
          ),
        ]);
      }
    });

    this.signaling.messages$
      .pipe(takeUntilDestroyed())
      .subscribe((message) => void this.handleSignalingMessage(message));

    this.webRtc.iceCandidate$
      .pipe(takeUntilDestroyed())
      .subscribe((candidate) =>
        this.signaling.sendIfConnected({ type: 'ice_candidate', candidate })
      );

    this.destroyRef.onDestroy(() => this.stopTimer());
  }

  ngOnInit(): void {
    void this.localMedia.startPreview();
    void this.signaling.connect().catch(() => undefined);
  }

  protected onEscapePress(): void {
    if (this.callStatus() === 'connected') {
      this.startOrNext();
    } else if (this.callStatus() === 'searching') {
      this.stopChat();
    }
  }

  protected onRequestCamera(): void {
    void this.localMedia.startPreview();
  }

  protected toggleAudio(): void {
    this.localMedia.toggleAudio();
  }

  protected toggleVideo(): void {
    this.localMedia.toggleVideo();
  }

  protected startOrNext(): void {
    if (this.callStatus() === 'searching') {
      return;
    }

    this.stopTimer();
    this.webRtc.closePeerConnection();
    this.sharedInterests.set([]);
    this.callStatus.set('searching');
    this.messages.set([this.createMessage('system', 'scanning for matching vibe...')]);

    void this.sendJoinRequest();
  }

  protected stopChat(): void {
    this.stopTimer();
    this.webRtc.closePeerConnection();
    this.sharedInterests.set([]);
    this.signaling.sendIfConnected({ type: 'leave' });

    if (this.callStatus() === 'idle') {
      return;
    }

    this.callStatus.set('disconnected');
    this.messages.update((prev) => [
      ...prev,
      this.createMessage('system', 'call ended · tap start for next'),
    ]);
  }

  protected onSendMessage(text: string): void {
    if (this.callStatus() !== 'connected') {
      return;
    }
    this.messages.update((prev) => [...prev, this.createMessage('me', text)]);
    this.signaling.sendIfConnected({ type: 'chat', text });
  }

  protected onToggleInterest(tag: string): void {
    const cleaned = tag.trim().toLowerCase().replace(/^#/, '').replace(/,/g, '');
    if (!cleaned) {
      return;
    }
    this.interests.update((current) => {
      if (current.includes(cleaned)) {
        return current.filter((item) => item !== cleaned);
      }
      if (current.length >= 8) {
        return current;
      }
      return [...current, cleaned];
    });
  }

  protected onAddInterest(tag: string): void {
    const cleaned = tag.trim().toLowerCase().replace(/^#/, '').replace(/,/g, '');
    if (!cleaned) {
      return;
    }
    this.interests.update((current) => {
      if (current.includes(cleaned) || current.length >= 8) {
        return current;
      }
      return [...current, cleaned];
    });
  }

  protected onRemoveInterest(tag: string): void {
    this.interests.update((current) => current.filter((item) => item !== tag));
  }

  private async sendJoinRequest(): Promise<void> {
    try {
      await this.signaling.send({ type: 'join', interests: this.interests() });
    } catch {
      this.callStatus.set('disconnected');
      this.messages.update((prev) => [
        ...prev,
        this.createMessage('system', 'unable to connect to signaling server on port 8080.'),
      ]);
    }
  }

  private async handleSignalingMessage(message: ServerSignalingMessage): Promise<void> {
    switch (message.type) {
      case 'searching':
        this.stopTimer();
        this.callStatus.set('searching');
        return;

      case 'matched': {
        this.callStatus.set('connected');
        this.startTimer();
        this.sharedInterests.set(message.shared_interests);
        const topicNote =
          message.shared_interests.length > 0
            ? `matched on ${message.shared_interests.map((tag) => `#${tag}`).join(' ')}`
            : 'matched!';
        this.messages.update((prev) => [...prev, this.createMessage('system', topicNote)]);

        try {
          const offer = await this.webRtc.startCall(message.initiator, this.localStream());
          if (offer) {
            await this.signaling.send({ type: 'offer', description: offer });
          }
        } catch {
          this.messages.update((prev) => [
            ...prev,
            this.createMessage('system', 'failed to initialize WebRTC peer connection.'),
          ]);
        }
        return;
      }

      case 'offer': {
        if (this.callStatus() !== 'connected') {
          return;
        }
        const answer = await this.webRtc.handleOffer(message.description, this.localStream());
        await this.signaling.send({ type: 'answer', description: answer });
        return;
      }

      case 'answer':
        if (this.callStatus() !== 'connected') {
          return;
        }
        await this.webRtc.handleAnswer(message.description);
        return;

      case 'ice_candidate':
        if (this.callStatus() !== 'connected') {
          return;
        }
        await this.webRtc.handleIceCandidate(message.candidate);
        return;

      case 'chat':
        if (this.callStatus() !== 'connected') {
          return;
        }
        this.messages.update((prev) => [...prev, this.createMessage('stranger', message.text)]);
        return;

      case 'peer_left':
        this.stopTimer();
        this.webRtc.closePeerConnection();
        this.sharedInterests.set([]);
        this.callStatus.set('disconnected');
        this.messages.update((prev) => [
          ...prev,
          this.createMessage(
            'system',
            message.reason === 'skipped' ? 'stranger skipped.' : 'stranger disconnected.'
          ),
        ]);
        return;

      case 'error':
        if (this.signaling.connectionState() === 'closed') {
          this.presence.setCounts(0, 0);
          if (this.isInSession()) {
            this.stopTimer();
            this.webRtc.closePeerConnection();
            this.sharedInterests.set([]);
            this.callStatus.set('disconnected');
          }
        }
        this.messages.update((prev) => [...prev, this.createMessage('system', message.detail)]);
        return;

      case 'presence':
        this.presence.setCounts(message.online_count, message.waiting_count);
        return;
    }
  }

  private startTimer(): void {
    this.stopTimer();
    this.callElapsedSeconds.set(0);
    this.timerId = setInterval(() => {
      this.callElapsedSeconds.update((seconds) => seconds + 1);
    }, 1000);
  }

  private stopTimer(): void {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    this.callElapsedSeconds.set(0);
  }

  private createMessage(sender: ChatSender, text: string): ChatMessage {
    this.messageCounter += 1;
    const timestamp = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    return {
      id: `msg-${this.messageCounter}`,
      sender,
      text,
      timestamp,
    };
  }
}

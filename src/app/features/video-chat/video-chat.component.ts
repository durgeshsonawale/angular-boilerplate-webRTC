import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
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
  /** Query parameter `?tags=tech,music` bound via withComponentInputBinding(). */
  readonly tags = input<string>();

  private readonly localMedia = inject(LocalMediaService);
  private readonly signaling = inject(SignalingService);
  private readonly webRtc = inject(WebRtcPeerService);

  protected readonly callStatus = signal<CallStatus>('idle');
  protected readonly messages = signal<ChatMessage[]>([]);
  protected readonly interests = signal<string[]>([]);
  protected readonly sharedInterests = signal<string[]>([]);
  protected readonly interestDraft = signal('');
  protected readonly onlineCount = signal(0);
  protected readonly waitingCount = signal(0);

  protected readonly localStream = this.localMedia.stream;
  protected readonly remoteStream = this.webRtc.remoteStream;
  protected readonly isAudioEnabled = this.localMedia.isAudioEnabled;
  protected readonly isVideoEnabled = this.localMedia.isVideoEnabled;
  protected readonly mediaError = this.localMedia.errorMessage;
  protected readonly signalingState = this.signaling.connectionState;

  protected readonly primaryActionLabel = computed(() => {
    switch (this.callStatus()) {
      case 'idle':
      case 'disconnected':
        return 'Start Chat';
      case 'searching':
        return 'Searching...';
      case 'connected':
        return 'Next Stranger';
    }
  });

  protected readonly isInSession = computed(
    () => this.callStatus() === 'searching' || this.callStatus() === 'connected'
  );

  private messageCounter = 0;

  constructor() {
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
            'Peer-to-peer connection failed. A TURN server may be required on this network.'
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

    this.webRtc.closePeerConnection();
    this.sharedInterests.set([]);
    this.callStatus.set('searching');
    this.messages.set([
      this.createMessage('system', 'Looking for a random peer to connect with...'),
    ]);

    void this.sendJoinRequest();
  }

  protected stopChat(): void {
    this.webRtc.closePeerConnection();
    this.sharedInterests.set([]);
    this.signaling.sendIfConnected({ type: 'leave' });

    if (this.callStatus() === 'idle') {
      return;
    }

    this.callStatus.set('disconnected');
    this.messages.update((prev) => [
      ...prev,
      this.createMessage('system', 'You disconnected from the chat.'),
    ]);
  }

  protected onSendMessage(text: string): void {
    if (this.callStatus() !== 'connected') {
      return;
    }
    this.messages.update((prev) => [...prev, this.createMessage('me', text)]);
    this.signaling.sendIfConnected({ type: 'chat', text });
  }

  protected onInterestInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.interestDraft.set(target.value);
  }

  protected addInterest(event: Event): void {
    event.preventDefault();
    const cleaned = this.interestDraft().trim().toLowerCase().replace(/,/g, '');
    if (!cleaned) {
      return;
    }
    this.interests.update((current) => {
      if (current.includes(cleaned) || current.length >= 8) {
        return current;
      }
      return [...current, cleaned];
    });
    this.interestDraft.set('');
  }

  protected removeInterest(tag: string): void {
    this.interests.update((current) => current.filter((item) => item !== tag));
  }

  private async sendJoinRequest(): Promise<void> {
    try {
      await this.signaling.send({ type: 'join', interests: this.interests() });
    } catch {
      this.callStatus.set('disconnected');
      this.messages.update((prev) => [
        ...prev,
        this.createMessage(
          'system',
          'Unable to connect to signaling server. Make sure FastAPI is running on port 8080.'
        ),
      ]);
    }
  }

  private async handleSignalingMessage(message: ServerSignalingMessage): Promise<void> {
    switch (message.type) {
      case 'searching':
        this.callStatus.set('searching');
        return;

      case 'matched': {
        this.callStatus.set('connected');
        this.sharedInterests.set(message.shared_interests);
        const topicNote =
          message.shared_interests.length > 0
            ? `Shared interests: ${message.shared_interests.join(', ')}.`
            : 'You are now chatting with a random stranger.';
        this.messages.update((prev) => [...prev, this.createMessage('system', topicNote)]);

        try {
          const offer = await this.webRtc.startCall(message.initiator, this.localStream());
          if (offer) {
            await this.signaling.send({ type: 'offer', description: offer });
          }
        } catch {
          this.messages.update((prev) => [
            ...prev,
            this.createMessage('system', 'Failed to initialize WebRTC peer connection.'),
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
        this.webRtc.closePeerConnection();
        this.sharedInterests.set([]);
        this.callStatus.set('disconnected');
        this.messages.update((prev) => [
          ...prev,
          this.createMessage(
            'system',
            message.reason === 'skipped'
              ? 'Stranger skipped to the next chat.'
              : 'Stranger disconnected from the chat.'
          ),
        ]);
        return;

      case 'error':
        if (this.signalingState() === 'closed') {
          this.onlineCount.set(0);
          this.waitingCount.set(0);
          if (this.isInSession()) {
            this.webRtc.closePeerConnection();
            this.sharedInterests.set([]);
            this.callStatus.set('disconnected');
          }
        }
        this.messages.update((prev) => [...prev, this.createMessage('system', message.detail)]);
        return;

      case 'presence':
        this.onlineCount.set(message.online_count);
        this.waitingCount.set(message.waiting_count);
        return;
    }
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

import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PresenceStateService } from '../../core/services/presence-state.service';
import { LocalMediaService } from '../video-chat/services/local-media.service';
import { PeerTileComponent } from './components/peer-tile/peer-tile.component';
import { RoomSummary, RoomVisibility } from './models/topic-rooms.models';
import { MeshRoomService } from './services/mesh-room.service';
import { RoomsApiService } from './services/rooms-api.service';

@Component({
  selector: 'app-topic-rooms',
  imports: [PeerTileComponent],
  providers: [LocalMediaService, MeshRoomService],
  templateUrl: './topic-rooms.component.html',
  styleUrl: './topic-rooms.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:keydown.escape)': 'onEscapePress()',
  },
})
export class TopicRoomsComponent implements OnInit {
  /** Optional invite link `?room=rm-a1b2` bound via withComponentInputBinding(). */
  readonly room = input<string>();

  private readonly presence = inject(PresenceStateService);
  private readonly roomsApi = inject(RoomsApiService);
  private readonly localMedia = inject(LocalMediaService);
  private readonly meshRoom = inject(MeshRoomService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly chatFeedRef = viewChild<ElementRef<HTMLDivElement>>('roomChatFeed');
  private readonly spotlightVideoRef = viewChild<ElementRef<HTMLVideoElement>>('spotlightVideo');

  // Lobby form & directory state
  protected readonly rooms = signal<RoomSummary[]>([]);
  protected readonly isLoadingRooms = signal(false);
  protected readonly lobbyError = signal<string | null>(null);
  protected readonly newTopic = signal('');
  protected readonly newTags = signal('');
  protected readonly newCapacity = signal(4);
  protected readonly newVisibility = signal<RoomVisibility>('public');
  protected readonly isCreating = signal(false);

  // Active room state
  protected readonly handle = this.presence.handle;
  protected readonly activeRoom = this.meshRoom.activeRoom;
  protected readonly isHost = this.meshRoom.isHost;
  protected readonly remotePeers = this.meshRoom.peers;
  protected readonly remoteStreams = this.meshRoom.remoteStreams;
  protected readonly messages = this.meshRoom.messages;
  protected readonly roomError = this.meshRoom.roomError;
  protected readonly isConnecting = this.meshRoom.isConnecting;
  protected readonly isScreenSharing = this.meshRoom.isScreenSharing;
  protected readonly screenStream = this.meshRoom.screenStream;
  protected readonly isHandRaised = this.meshRoom.isHandRaised;

  protected readonly localStream = this.localMedia.stream;
  protected readonly isAudioEnabled = this.localMedia.isAudioEnabled;
  protected readonly isVideoEnabled = this.localMedia.isVideoEnabled;

  protected readonly chatDraft = signal('');
  protected readonly inviteCopied = signal(false);
  protected readonly isHistoryOpen = signal(false);
  protected readonly unreadCount = signal(0);

  protected readonly totalParticipants = computed(() => 1 + this.remotePeers().length);
  protected readonly seatDots = computed(() => {
    const room = this.activeRoom();
    if (!room) {
      return [];
    }
    return Array.from({ length: room.max_participants }, (_, index) => index < this.totalParticipants());
  });

  protected readonly toastMessages = computed(() =>
    this.messages()
      .filter((msg) => msg.sender !== 'system')
      .slice(-5)
  );

  protected readonly localInitials = computed(() => {
    const parts = this.handle()
      .trim()
      .split(/\s+/)
      .filter((part) => part.length > 0);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return (parts[0]?.slice(0, 2) || 'YO').toUpperCase();
  });

  protected readonly openSeats = computed(() => {
    const room = this.activeRoom();
    if (!room) {
      return [];
    }
    const openCount = Math.max(0, room.max_participants - this.totalParticipants());
    return Array.from({ length: openCount }, (_, index) => this.totalParticipants() + index + 1);
  });

  protected readonly presentingInfo = computed(() => {
    if (this.isScreenSharing()) {
      return {
        presenterName: `${this.handle().trim() || 'you'} (you)`,
        isLocal: true,
        stream: this.screenStream(),
      };
    }
    const sharingPeer = this.remotePeers().find((peer) => peer.screen_sharing);
    if (!sharingPeer) {
      return null;
    }
    return {
      presenterName: sharingPeer.name,
      isLocal: false,
      stream: this.remoteStreams()[sharingPeer.peer_id] ?? null,
    };
  });

  private joinedFromQuery = false;
  private seenChatCount = 0;

  constructor() {
    effect(() => {
      const targetRoomId = this.room();
      if (targetRoomId && !this.joinedFromQuery && !this.activeRoom()) {
        this.joinedFromQuery = true;
        void this.joinRoomById(targetRoomId);
      }
    });

    effect(() => {
      const stream = this.localStream();
      const muted = !this.isAudioEnabled();
      const camOn = this.isVideoEnabled();
      if (this.activeRoom()) {
        void this.meshRoom.updateLocalMedia(stream, muted, camOn);
      }
    });

    effect(() => {
      const msgs = this.messages();
      const peerMsgCount = msgs.filter((m) => m.sender === 'peer').length;
      if (peerMsgCount > this.seenChatCount && !this.isHistoryOpen()) {
        this.unreadCount.update((count) => count + (peerMsgCount - this.seenChatCount));
      }
      this.seenChatCount = peerMsgCount;

      const feed = this.chatFeedRef()?.nativeElement;
      if (feed) {
        queueMicrotask(() => {
          feed.scrollTop = feed.scrollHeight;
        });
      }
    });

    effect(() => {
      const video = this.spotlightVideoRef()?.nativeElement;
      const info = this.presentingInfo();
      if (video && info) {
        video.muted = info.isLocal;
        if (video.srcObject !== info.stream) {
          video.srcObject = info.stream;
        }
      }
    });
  }

  ngOnInit(): void {
    this.loadRooms();
    const timer = setInterval(() => {
      if (!this.activeRoom()) {
        this.loadRooms();
      }
    }, 10000);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  protected onEscapePress(): void {
    if (this.isHistoryOpen()) {
      this.isHistoryOpen.set(false);
    }
  }

  protected loadRooms(): void {
    this.isLoadingRooms.set(true);
    this.roomsApi
      .listRooms()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.rooms.set(response.rooms);
          this.isLoadingRooms.set(false);
          this.lobbyError.set(null);
        },
        error: () => {
          this.isLoadingRooms.set(false);
          this.lobbyError.set('unable to load rooms · check FastAPI on port 8080.');
        },
      });
  }

  protected roomSeatDots(room: RoomSummary): boolean[] {
    return Array.from({ length: room.max_participants }, (_, i) => i < room.participant_count);
  }

  protected onTopicInput(event: Event): void {
    this.newTopic.set((event.target as HTMLInputElement).value);
  }

  protected onTagsInput(event: Event): void {
    this.newTags.set((event.target as HTMLInputElement).value);
  }

  protected setCapacity(cap: number): void {
    this.newCapacity.set(cap);
  }

  protected setVisibility(visibility: RoomVisibility): void {
    this.newVisibility.set(visibility);
  }

  protected onCreateRoom(event: Event): void {
    event.preventDefault();
    const topic = this.newTopic().trim();
    if (topic.length < 2 || this.isCreating()) {
      return;
    }

    const tags = this.newTags()
      .split(',')
      .map((tag) => tag.trim().toLowerCase().replace(/^#/, ''))
      .filter((tag) => tag.length > 0)
      .slice(0, 3);

    this.isCreating.set(true);
    this.lobbyError.set(null);

    this.roomsApi
      .createRoom({
        topic,
        tags,
        max_participants: this.newCapacity(),
        visibility: this.newVisibility(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (created) => {
          this.isCreating.set(false);
          this.newTopic.set('');
          this.newTags.set('');
          void this.enterRoom(created.id);
        },
        error: () => {
          this.isCreating.set(false);
          this.lobbyError.set('unable to create room.');
        },
      });
  }

  protected async joinRoomById(roomId: string): Promise<void> {
    this.roomsApi
      .getRoom(roomId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (found) => {
          if (found.participant_count >= found.max_participants) {
            this.lobbyError.set(`room "${found.topic}" is already full.`);
            return;
          }
          void this.enterRoom(found.id);
        },
        error: () => {
          this.lobbyError.set('that topic room no longer exists.');
        },
      });
  }

  protected leaveRoom(): void {
    this.meshRoom.leaveRoom();
    this.localMedia.stopPreview();
    this.isHistoryOpen.set(false);
    this.unreadCount.set(0);
    this.seenChatCount = 0;
    this.loadRooms();
  }

  protected toggleAudio(): void {
    this.localMedia.toggleAudio();
  }

  protected toggleVideo(): void {
    this.localMedia.toggleVideo();
  }

  protected toggleScreenShare(): void {
    void this.meshRoom.toggleScreenShare();
  }

  protected toggleHandRaise(): void {
    this.meshRoom.toggleHandRaise();
  }

  protected toggleHistory(): void {
    this.isHistoryOpen.update((open) => !open);
    if (this.isHistoryOpen()) {
      this.unreadCount.set(0);
    }
  }

  protected copyInviteLink(): void {
    const room = this.activeRoom();
    if (!room || typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    const url = `${window.location.origin}/?room=${encodeURIComponent(room.id)}`;
    void navigator.clipboard.writeText(url).then(() => {
      this.inviteCopied.set(true);
      setTimeout(() => this.inviteCopied.set(false), 1600);
    });
  }

  protected onChatDraftInput(event: Event): void {
    this.chatDraft.set((event.target as HTMLInputElement).value);
  }

  protected onSendRoomChat(event: Event): void {
    event.preventDefault();
    const text = this.chatDraft().trim();
    if (!text) {
      return;
    }
    this.meshRoom.sendChat(text);
    this.chatDraft.set('');
  }

  protected roomMatrixSlots(room: RoomSummary): (string | null)[] {
    return Array.from({ length: room.max_participants }, (_, idx) => {
      const peer = room.participants[idx];
      return peer ? peer.initials : null;
    });
  }

  protected formatChannelNumber(index: number): string {
    return String(index + 1).padStart(2, '0');
  }

  private async enterRoom(roomId: string): Promise<void> {
    this.isHistoryOpen.set(false);
    this.unreadCount.set(0);
    this.seenChatCount = 0;
    await this.localMedia.startPreview();
    const name = this.handle().trim() || 'you';
    this.meshRoom.joinRoom(
      roomId,
      name,
      this.localStream(),
      !this.isAudioEnabled(),
      this.isVideoEnabled()
    );
  }
}

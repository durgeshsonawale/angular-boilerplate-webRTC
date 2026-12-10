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
})
export class TopicRoomsComponent implements OnInit {
  /** Optional invite link `?room=rm-a1b2` bound via withComponentInputBinding(). */
  readonly room = input<string>();

  private readonly roomsApi = inject(RoomsApiService);
  private readonly localMedia = inject(LocalMediaService);
  private readonly meshRoom = inject(MeshRoomService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly chatFeedRef = viewChild<ElementRef<HTMLDivElement>>('roomChatFeed');

  // Lobby form & directory state
  protected readonly rooms = signal<RoomSummary[]>([]);
  protected readonly isLoadingRooms = signal(false);
  protected readonly lobbyError = signal<string | null>(null);
  protected readonly displayName = signal('Guest');
  protected readonly newTopic = signal('');
  protected readonly newTags = signal('');
  protected readonly newCapacity = signal(4);
  protected readonly newVisibility = signal<RoomVisibility>('public');
  protected readonly isCreating = signal(false);

  // Active room state
  protected readonly activeRoom = this.meshRoom.activeRoom;
  protected readonly isHost = this.meshRoom.isHost;
  protected readonly remotePeers = this.meshRoom.peers;
  protected readonly remoteStreams = this.meshRoom.remoteStreams;
  protected readonly messages = this.meshRoom.messages;
  protected readonly roomError = this.meshRoom.roomError;
  protected readonly isConnecting = this.meshRoom.isConnecting;
  protected readonly isScreenSharing = this.meshRoom.isScreenSharing;
  protected readonly isHandRaised = this.meshRoom.isHandRaised;

  protected readonly localStream = this.localMedia.stream;
  protected readonly isAudioEnabled = this.localMedia.isAudioEnabled;
  protected readonly isVideoEnabled = this.localMedia.isVideoEnabled;

  protected readonly chatDraft = signal('');
  protected readonly inviteCopied = signal(false);

  protected readonly totalParticipants = computed(() => 1 + this.remotePeers().length);
  protected readonly localInitials = computed(() => {
    const parts = this.displayName()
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

  private joinedFromQuery = false;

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
      this.messages();
      const feed = this.chatFeedRef()?.nativeElement;
      if (feed) {
        queueMicrotask(() => {
          feed.scrollTop = feed.scrollHeight;
        });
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
          this.lobbyError.set('Unable to load topic rooms. Ensure FastAPI is running.');
        },
      });
  }

  protected onDisplayNameInput(event: Event): void {
    this.displayName.set((event.target as HTMLInputElement).value);
  }

  protected onTopicInput(event: Event): void {
    this.newTopic.set((event.target as HTMLInputElement).value);
  }

  protected onTagsInput(event: Event): void {
    this.newTags.set((event.target as HTMLInputElement).value);
  }

  protected onCapacityChange(event: Event): void {
    this.newCapacity.set(Number((event.target as HTMLSelectElement).value) || 4);
  }

  protected onVisibilityChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value;
    this.newVisibility.set(val === 'private' ? 'private' : 'public');
  }

  protected onCreateRoom(event: Event): void {
    event.preventDefault();
    const topic = this.newTopic().trim();
    if (topic.length < 2 || this.isCreating()) {
      return;
    }

    const tags = this.newTags()
      .split(',')
      .map((tag) => tag.trim().toLowerCase())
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
          this.lobbyError.set('Unable to create topic room.');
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
            this.lobbyError.set(`Room "${found.topic}" is already full.`);
            return;
          }
          void this.enterRoom(found.id);
        },
        error: () => {
          this.lobbyError.set('That topic room no longer exists.');
        },
      });
  }

  protected leaveRoom(): void {
    this.meshRoom.leaveRoom();
    this.localMedia.stopPreview();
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

  protected copyInviteLink(): void {
    const room = this.activeRoom();
    if (!room || typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    const url = `${window.location.origin}/rooms?room=${encodeURIComponent(room.id)}`;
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

  private async enterRoom(roomId: string): Promise<void> {
    await this.localMedia.startPreview();
    const name = this.displayName().trim() || 'Guest';
    this.meshRoom.joinRoom(
      roomId,
      name,
      this.localStream(),
      !this.isAudioEnabled(),
      this.isVideoEnabled()
    );
  }
}

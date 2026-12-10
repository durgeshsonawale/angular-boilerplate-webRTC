import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { LocalMediaService } from '../video-chat/services/local-media.service';
import { ParticipantSummary, RoomChatEntry, RoomSummary } from './models/topic-rooms.models';
import { MeshRoomService } from './services/mesh-room.service';
import { RoomsApiService } from './services/rooms-api.service';
import { TopicRoomsComponent } from './topic-rooms.component';

describe('TopicRoomsComponent', () => {
  let mockRoomsApi: {
    listRooms: jasmine.Spy;
    createRoom: jasmine.Spy;
    getRoom: jasmine.Spy;
  };
  let mockMediaService: {
    stream: ReturnType<typeof signal<MediaStream | null>>;
    isAudioEnabled: ReturnType<typeof signal<boolean>>;
    isVideoEnabled: ReturnType<typeof signal<boolean>>;
    errorMessage: ReturnType<typeof signal<string | null>>;
    startPreview: jasmine.Spy;
    stopPreview: jasmine.Spy;
    toggleAudio: jasmine.Spy;
    toggleVideo: jasmine.Spy;
  };
  let mockMeshService: {
    activeRoom: ReturnType<typeof signal<RoomSummary | null>>;
    isHost: ReturnType<typeof signal<boolean>>;
    peers: ReturnType<typeof signal<ParticipantSummary[]>>;
    remoteStreams: ReturnType<typeof signal<Record<string, MediaStream>>>;
    messages: ReturnType<typeof signal<RoomChatEntry[]>>;
    roomError: ReturnType<typeof signal<string | null>>;
    isConnecting: ReturnType<typeof signal<boolean>>;
    isScreenSharing: ReturnType<typeof signal<boolean>>;
    isHandRaised: ReturnType<typeof signal<boolean>>;
    joinRoom: jasmine.Spy;
    sendChat: jasmine.Spy;
    updateLocalMedia: jasmine.Spy;
    toggleScreenShare: jasmine.Spy;
    toggleHandRaise: jasmine.Spy;
    leaveRoom: jasmine.Spy;
  };

  beforeEach(async () => {
    const sampleRoom: RoomSummary = {
      id: 'rm-abc123',
      topic: 'Angular + WebRTC Mesh',
      tags: ['angular', 'webrtc'],
      max_participants: 4,
      visibility: 'public',
      participant_count: 2,
      participants: [
        {
          peer_id: 'p1',
          name: 'Aarav',
          initials: 'AK',
          host: true,
          muted: false,
          cam_on: true,
          hand_raised: false,
          screen_sharing: false,
        },
        {
          peer_id: 'p2',
          name: 'Maya',
          initials: 'MR',
          host: false,
          muted: true,
          cam_on: true,
          hand_raised: false,
          screen_sharing: false,
        },
      ],
    };

    const fullRoom: RoomSummary = {
      id: 'rm-full',
      topic: 'Full Room',
      tags: ['music'],
      max_participants: 4,
      visibility: 'public',
      participant_count: 4,
      participants: [],
    };

    mockRoomsApi = {
      listRooms: jasmine.createSpy('listRooms').and.returnValue(of({ rooms: [sampleRoom, fullRoom] })),
      createRoom: jasmine.createSpy('createRoom').and.returnValue(of(sampleRoom)),
      getRoom: jasmine.createSpy('getRoom').and.returnValue(of(sampleRoom)),
    };

    mockMediaService = {
      stream: signal<MediaStream | null>(null),
      isAudioEnabled: signal(true),
      isVideoEnabled: signal(true),
      errorMessage: signal<string | null>(null),
      startPreview: jasmine.createSpy('startPreview').and.resolveTo(),
      stopPreview: jasmine.createSpy('stopPreview'),
      toggleAudio: jasmine.createSpy('toggleAudio'),
      toggleVideo: jasmine.createSpy('toggleVideo'),
    };

    mockMeshService = {
      activeRoom: signal<RoomSummary | null>(null),
      isHost: signal(false),
      peers: signal<ParticipantSummary[]>([]),
      remoteStreams: signal<Record<string, MediaStream>>({}),
      messages: signal<RoomChatEntry[]>([]),
      roomError: signal<string | null>(null),
      isConnecting: signal(false),
      isScreenSharing: signal(false),
      isHandRaised: signal(false),
      joinRoom: jasmine.createSpy('joinRoom'),
      sendChat: jasmine.createSpy('sendChat'),
      updateLocalMedia: jasmine.createSpy('updateLocalMedia').and.resolveTo(),
      toggleScreenShare: jasmine.createSpy('toggleScreenShare').and.resolveTo(),
      toggleHandRaise: jasmine.createSpy('toggleHandRaise'),
      leaveRoom: jasmine.createSpy('leaveRoom'),
    };

    await TestBed.configureTestingModule({
      imports: [TopicRoomsComponent],
      providers: [{ provide: RoomsApiService, useValue: mockRoomsApi }],
    })
      .overrideComponent(TopicRoomsComponent, {
        set: {
          providers: [
            { provide: LocalMediaService, useValue: mockMediaService },
            { provide: MeshRoomService, useValue: mockMeshService },
          ],
        },
      })
      .compileComponents();
  });

  it('should list public rooms, disable full rooms, and render active 4-seat group view', () => {
    const fixture = TestBed.createComponent(TopicRoomsComponent);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const cards = compiled.querySelectorAll('.room-card');
    expect(cards.length).toBe(2);

    const joinButtons = compiled.querySelectorAll('.room-card button');
    expect((joinButtons[0] as HTMLButtonElement).disabled).toBeFalse();
    expect((joinButtons[1] as HTMLButtonElement).disabled).toBeTrue();
    expect(joinButtons[1].textContent).toContain('Room Full');

    // Simulate active room joined with 1 remote peer -> 2 occupied + 2 open seats
    mockMeshService.activeRoom.set({
      id: 'rm-abc123',
      topic: 'Angular + WebRTC Mesh',
      tags: ['angular'],
      max_participants: 4,
      visibility: 'public',
      participant_count: 2,
      participants: [],
    });
    mockMeshService.isHost.set(true);
    mockMeshService.peers.set([
      {
        peer_id: 'p2',
        name: 'Maya',
        initials: 'MR',
        host: false,
        muted: true,
        cam_on: true,
        hand_raised: true,
        screen_sharing: false,
      },
    ]);
    fixture.detectChanges();

    expect(compiled.querySelectorAll('app-peer-tile').length).toBe(2);
    expect(compiled.querySelectorAll('.open-seat-tile').length).toBe(2);
    expect(compiled.textContent).toContain('2 / 4 participants');
  });

  it('should create a room with topic and tags', () => {
    const fixture = TestBed.createComponent(TopicRoomsComponent);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const topicInput = compiled.querySelector('#room-topic') as HTMLInputElement;
    topicInput.value = 'Design Review';
    topicInput.dispatchEvent(new Event('input'));

    const tagsInput = compiled.querySelector('#room-tags') as HTMLInputElement;
    tagsInput.value = 'ui, ux';
    tagsInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const form = compiled.querySelector('.create-room-form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));

    expect(mockRoomsApi.createRoom).toHaveBeenCalledWith({
      topic: 'Design Review',
      tags: ['ui', 'ux'],
      max_participants: 4,
      visibility: 'public',
    });
  });
});

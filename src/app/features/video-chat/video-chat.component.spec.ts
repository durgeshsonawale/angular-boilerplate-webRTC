import { signal } from '@angular/core';
import { fakeAsync, flushMicrotasks, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { ServerSignalingMessage } from './models/video-chat.models';
import { LocalMediaService } from './services/local-media.service';
import { SignalingConnectionState, SignalingService } from './services/signaling.service';
import { WebRtcPeerService } from './services/webrtc-peer.service';
import { VideoChatComponent } from './video-chat.component';

describe('VideoChatComponent', () => {
  let mockMediaService: {
    stream: ReturnType<typeof signal<MediaStream | null>>;
    isAudioEnabled: ReturnType<typeof signal<boolean>>;
    isVideoEnabled: ReturnType<typeof signal<boolean>>;
    errorMessage: ReturnType<typeof signal<string | null>>;
    startPreview: jasmine.Spy;
    toggleAudio: jasmine.Spy;
    toggleVideo: jasmine.Spy;
  };
  let mockSignalingService: {
    connectionState: ReturnType<typeof signal<SignalingConnectionState>>;
    messagesSubject: Subject<ServerSignalingMessage>;
    messages$: ReturnType<Subject<ServerSignalingMessage>['asObservable']>;
    connect: jasmine.Spy;
    send: jasmine.Spy;
    sendIfConnected: jasmine.Spy;
  };
  let mockWebRtcService: {
    remoteStream: ReturnType<typeof signal<MediaStream | null>>;
    peerConnectionState: ReturnType<typeof signal<RTCPeerConnectionState | 'idle'>>;
    iceCandidateSubject: Subject<RTCIceCandidateInit>;
    iceCandidate$: ReturnType<Subject<RTCIceCandidateInit>['asObservable']>;
    startCall: jasmine.Spy;
    handleOffer: jasmine.Spy;
    handleAnswer: jasmine.Spy;
    handleIceCandidate: jasmine.Spy;
    attachLocalStream: jasmine.Spy;
    closePeerConnection: jasmine.Spy;
  };

  beforeEach(async () => {
    const audioEnabled = signal(true);
    const videoEnabled = signal(true);
    const messagesSubject = new Subject<ServerSignalingMessage>();
    const iceCandidateSubject = new Subject<RTCIceCandidateInit>();

    mockMediaService = {
      stream: signal<MediaStream | null>(null),
      isAudioEnabled: audioEnabled,
      isVideoEnabled: videoEnabled,
      errorMessage: signal<string | null>(null),
      startPreview: jasmine.createSpy('startPreview').and.resolveTo(),
      toggleAudio: jasmine
        .createSpy('toggleAudio')
        .and.callFake(() => audioEnabled.update((v) => !v)),
      toggleVideo: jasmine
        .createSpy('toggleVideo')
        .and.callFake(() => videoEnabled.update((v) => !v)),
    };

    mockSignalingService = {
      connectionState: signal<SignalingConnectionState>('open'),
      messagesSubject,
      messages$: messagesSubject.asObservable(),
      connect: jasmine.createSpy('connect').and.resolveTo(),
      send: jasmine.createSpy('send').and.resolveTo(),
      sendIfConnected: jasmine.createSpy('sendIfConnected'),
    };

    mockWebRtcService = {
      remoteStream: signal<MediaStream | null>(null),
      peerConnectionState: signal<RTCPeerConnectionState | 'idle'>('idle'),
      iceCandidateSubject,
      iceCandidate$: iceCandidateSubject.asObservable(),
      startCall: jasmine.createSpy('startCall').and.resolveTo({ type: 'offer', sdp: 'v=0' }),
      handleOffer: jasmine.createSpy('handleOffer').and.resolveTo({ type: 'answer', sdp: 'v=0' }),
      handleAnswer: jasmine.createSpy('handleAnswer').and.resolveTo(),
      handleIceCandidate: jasmine.createSpy('handleIceCandidate').and.resolveTo(),
      attachLocalStream: jasmine.createSpy('attachLocalStream').and.resolveTo(),
      closePeerConnection: jasmine.createSpy('closePeerConnection'),
    };

    await TestBed.configureTestingModule({
      imports: [VideoChatComponent],
    })
      .overrideComponent(VideoChatComponent, {
        set: {
          providers: [
            { provide: LocalMediaService, useValue: mockMediaService },
            { provide: SignalingService, useValue: mockSignalingService },
            { provide: WebRtcPeerService, useValue: mockWebRtcService },
          ],
        },
      })
      .compileComponents();
  });

  it('should join signaling queue, start WebRTC call on match, relay chat, and stop cleanly', fakeAsync(() => {
    const fixture = TestBed.createComponent(VideoChatComponent);
    fixture.detectChanges();

    expect(mockMediaService.startPreview).toHaveBeenCalled();

    const compiled = fixture.nativeElement as HTMLElement;
    const startBtn = compiled.querySelector('.control-bar__primary button') as HTMLButtonElement;
    expect(startBtn.textContent?.trim()).toBe('Start Chat');

    startBtn.click();
    fixture.detectChanges();
    expect(mockSignalingService.send).toHaveBeenCalledWith({ type: 'join', interests: [] });
    expect(compiled.querySelector('.status-pill')?.textContent).toContain(
      'Searching for a stranger...'
    );

    mockSignalingService.messagesSubject.next({
      type: 'matched',
      room_id: 'room-1',
      initiator: true,
      shared_interests: ['webrtc'],
    });
    flushMicrotasks();
    fixture.detectChanges();

    expect(compiled.querySelector('.status-pill')?.textContent).toContain('Connected · P2P');
    expect(compiled.querySelector('.interest-match')?.textContent).toContain('webrtc');
    expect(mockWebRtcService.startCall).toHaveBeenCalledWith(true, null);
    expect(mockSignalingService.send).toHaveBeenCalledWith({
      type: 'offer',
      description: { type: 'offer', sdp: 'v=0' },
    });

    mockSignalingService.messagesSubject.next({ type: 'chat', text: 'Hello from stranger' });
    fixture.detectChanges();
    expect(compiled.textContent).toContain('Hello from stranger');

    const stopBtn = compiled.querySelectorAll('.control-bar__primary button')[1] as HTMLButtonElement;
    stopBtn.click();
    fixture.detectChanges();

    expect(mockSignalingService.sendIfConnected).toHaveBeenCalledWith({ type: 'leave' });
    expect(mockWebRtcService.closePeerConnection).toHaveBeenCalled();
    expect(compiled.querySelector('.status-pill')?.textContent).toContain('Chat ended');
  }));

  it('should add and remove interest tags', () => {
    const fixture = TestBed.createComponent(VideoChatComponent);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const interestInput = compiled.querySelector('.interests-input') as HTMLInputElement;
    interestInput.value = 'WebRTC';
    interestInput.dispatchEvent(new Event('input'));

    const form = compiled.querySelector('.interests-form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(compiled.querySelector('.tag-chip')?.textContent).toContain('#webrtc');

    const removeBtn = compiled.querySelector('.tag-chip__remove') as HTMLButtonElement;
    removeBtn.click();
    fixture.detectChanges();

    expect(compiled.querySelector('.tag-chip')).toBeNull();
  });

  it('should ignore stale signaling frames while searching and reset if socket drops', () => {
    const fixture = TestBed.createComponent(VideoChatComponent);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const startBtn = compiled.querySelector('.control-bar__primary button') as HTMLButtonElement;
    startBtn.click();
    fixture.detectChanges();

    mockSignalingService.messagesSubject.next({
      type: 'offer',
      description: { type: 'offer', sdp: 'stale-sdp' },
    });
    mockSignalingService.messagesSubject.next({ type: 'chat', text: 'stale-chat' });
    fixture.detectChanges();

    expect(mockWebRtcService.handleOffer).not.toHaveBeenCalled();
    expect(compiled.textContent).not.toContain('stale-chat');

    mockSignalingService.connectionState.set('closed');
    mockSignalingService.messagesSubject.next({
      type: 'error',
      detail: 'Connection to signaling server was lost.',
    });
    fixture.detectChanges();

    expect(mockWebRtcService.closePeerConnection).toHaveBeenCalled();
    expect(compiled.querySelector('.status-pill')?.textContent).toContain('Chat ended');
    expect(compiled.textContent).toContain('Connection to signaling server was lost.');
  });

  it('should update live ready-for-call and waiting counts from presence broadcasts', () => {
    const fixture = TestBed.createComponent(VideoChatComponent);
    fixture.detectChanges();

    expect(mockSignalingService.connect).toHaveBeenCalled();

    mockSignalingService.messagesSubject.next({
      type: 'presence',
      online_count: 7,
      waiting_count: 3,
    });
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.presence-badge')?.textContent).toContain(
      '7 ready for call · 3 waiting'
    );
  });
});

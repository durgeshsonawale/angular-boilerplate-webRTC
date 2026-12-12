import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { fakeAsync, flushMicrotasks, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { PresenceStateService } from '../../core/services/presence-state.service';
import { ServerSignalingMessage } from './models/video-chat.models';
import { LocalMediaService } from './services/local-media.service';
import { SignalingConnectionState, SignalingService } from './services/signaling.service';
import { WebRtcPeerService } from './services/webrtc-peer.service';
import { VideoChatComponent } from './video-chat.component';

describe('VideoChatComponent', () => {
  let presenceState: PresenceStateService;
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
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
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

    presenceState = TestBed.inject(PresenceStateService);
  });

  it('should join queue, start WebRTC on match, relay chat, and end cleanly', fakeAsync(() => {
    const fixture = TestBed.createComponent(VideoChatComponent);
    fixture.detectChanges();

    expect(mockMediaService.startPreview).toHaveBeenCalled();
    expect(mockSignalingService.connect).toHaveBeenCalled();

    const compiled = fixture.nativeElement as HTMLElement;
    const startBtn = compiled.querySelector('.dock-btn--lime') as HTMLButtonElement;
    expect(startBtn.textContent?.trim()).toBe('start vibe');

    startBtn.click();
    fixture.detectChanges();
    expect(mockSignalingService.send).toHaveBeenCalledWith({ type: 'join', interests: [] });
    expect(compiled.querySelector('.status-pill')?.textContent).toContain('scanning...');

    mockSignalingService.messagesSubject.next({
      type: 'matched',
      room_id: 'room-1',
      initiator: true,
      shared_interests: ['webrtc'],
    });
    flushMicrotasks();
    fixture.detectChanges();

    expect(compiled.querySelector('.status-pill')?.textContent).toContain('live ·');
    expect(compiled.querySelector('.vibe-match-pill')?.textContent).toContain('#webrtc');
    expect(mockWebRtcService.startCall).toHaveBeenCalledWith(true, null);

    mockSignalingService.messagesSubject.next({ type: 'chat', text: 'yo from stranger' });
    fixture.detectChanges();
    expect(compiled.textContent).toContain('yo from stranger');

    const endBtn = compiled.querySelector('.dock-btn--end') as HTMLButtonElement;
    endBtn.click();
    fixture.detectChanges();

    expect(mockSignalingService.sendIfConnected).toHaveBeenCalledWith({ type: 'leave' });
    expect(mockWebRtcService.closePeerConnection).toHaveBeenCalled();
    expect(compiled.querySelector('.status-pill')?.textContent).toContain('ended');
  }));

  it('should add and remove vibe tags inline', () => {
    const fixture = TestBed.createComponent(VideoChatComponent);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const vibeInput = compiled.querySelector('.vibe-inline-input') as HTMLInputElement;
    vibeInput.value = 'WebRTC';
    vibeInput.dispatchEvent(new Event('input'));

    const form = compiled.querySelector('.vibe-inline-form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(compiled.querySelector('.vibe-chip.is-selected')?.textContent).toContain('#webrtc');

    const removeBtn = compiled.querySelector('.vibe-chip.is-selected button') as HTMLButtonElement;
    removeBtn.click();
    fixture.detectChanges();

    expect(compiled.querySelector('.vibe-chip.is-selected')).toBeNull();
  });

  it('should sync presence counts and redirect ?room= invites', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = spyOn(router, 'navigate').and.resolveTo(true);

    const fixture = TestBed.createComponent(VideoChatComponent);
    fixture.componentRef.setInput('room', 'rm-9999');
    fixture.detectChanges();

    expect(navigateSpy).toHaveBeenCalledWith(['/rooms'], {
      queryParams: { room: 'rm-9999' },
      replaceUrl: true,
    });

    mockSignalingService.messagesSubject.next({
      type: 'presence',
      online_count: 9,
      waiting_count: 4,
    });
    expect(presenceState.onlineCount()).toBe(9);
    expect(presenceState.waitingCount()).toBe(4);
  });
});

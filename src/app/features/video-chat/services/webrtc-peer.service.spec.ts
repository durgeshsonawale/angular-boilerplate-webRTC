import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { WebRtcPeerService } from './webrtc-peer.service';

describe('WebRtcPeerService', () => {
  let service: WebRtcPeerService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), WebRtcPeerService],
    });
    service = TestBed.inject(WebRtcPeerService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    service.closePeerConnection();
    httpTesting.verify();
  });

  it('should fetch ICE servers from /api/rtc-config when starting a call', async () => {
    const callPromise = service.startCall(true, null);

    const req = httpTesting.expectOne((request) => request.url.endsWith('/api/rtc-config'));
    expect(req.request.method).toBe('GET');
    req.flush({ iceServers: [{ urls: ['stun:stun.l.google.com:19302'] }] });

    const offer = await callPromise;
    expect(offer?.type).toBe('offer');
    expect(offer?.sdp).toBeTruthy();
  });
});

import { inject, Injectable, OnDestroy, signal } from '@angular/core';
import { firstValueFrom, Subject } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import { RtcConfigResponse } from '../models/video-chat.models';

const FALLBACK_ICE_SERVERS: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];

/**
 * Manages the active RTCPeerConnection lifecycle, ICE candidate buffering,
 * and remote MediaStream state for peer-to-peer streaming.
 */
@Injectable()
export class WebRtcPeerService implements OnDestroy {
  private readonly api = inject(ApiService);

  readonly remoteStream = signal<MediaStream | null>(null);
  readonly peerConnectionState = signal<RTCPeerConnectionState | 'idle'>('idle');

  private readonly iceCandidateSubject = new Subject<RTCIceCandidateInit>();
  readonly iceCandidate$ = this.iceCandidateSubject.asObservable();

  private peerConnection: RTCPeerConnection | null = null;
  private pendingCandidates: RTCIceCandidateInit[] = [];
  private iceServersCache: RTCIceServer[] | null = null;

  async startCall(
    initiator: boolean,
    localStream: MediaStream | null
  ): Promise<RTCSessionDescriptionInit | null> {
    const pc = await this.createPeerConnection(localStream);

    if (!initiator) {
      return null;
    }

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    return offer;
  }

  async handleOffer(
    description: RTCSessionDescriptionInit,
    localStream: MediaStream | null
  ): Promise<RTCSessionDescriptionInit> {
    const pc = this.peerConnection ?? (await this.createPeerConnection(localStream));
    await pc.setRemoteDescription(new RTCSessionDescription(description));
    await this.flushPendingCandidates(pc);

    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    return answer;
  }

  async handleAnswer(description: RTCSessionDescriptionInit): Promise<void> {
    if (!this.peerConnection) {
      return;
    }
    await this.peerConnection.setRemoteDescription(new RTCSessionDescription(description));
    await this.flushPendingCandidates(this.peerConnection);
  }

  async handleIceCandidate(candidate: RTCIceCandidateInit): Promise<void> {
    if (!this.peerConnection || !this.peerConnection.remoteDescription) {
      this.pendingCandidates.push(candidate);
      return;
    }
    await this.peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
  }

  async attachLocalStream(stream: MediaStream | null): Promise<void> {
    if (!this.peerConnection || !stream) {
      return;
    }

    const senders = this.peerConnection.getSenders();
    for (const track of stream.getTracks()) {
      const existingSender = senders.find((sender) => sender.track?.kind === track.kind);
      if (existingSender) {
        await existingSender.replaceTrack(track);
      }
    }
  }

  closePeerConnection(): void {
    this.pendingCandidates = [];
    if (this.peerConnection) {
      this.peerConnection.ontrack = null;
      this.peerConnection.onicecandidate = null;
      this.peerConnection.onconnectionstatechange = null;
      this.peerConnection.close();
      this.peerConnection = null;
    }
    this.remoteStream.set(null);
    this.peerConnectionState.set('idle');
  }

  ngOnDestroy(): void {
    this.closePeerConnection();
    this.iceCandidateSubject.complete();
  }

  private async createPeerConnection(localStream: MediaStream | null): Promise<RTCPeerConnection> {
    this.closePeerConnection();

    const iceServers = await this.loadIceServers();
    const pc = new RTCPeerConnection({ iceServers });
    this.peerConnection = pc;

    if (localStream && localStream.getTracks().length > 0) {
      for (const track of localStream.getTracks()) {
        pc.addTrack(track, localStream);
      }
    } else {
      pc.addTransceiver('video', { direction: 'recvonly' });
      pc.addTransceiver('audio', { direction: 'recvonly' });
    }

    pc.ontrack = (event: RTCTrackEvent) => {
      const [incomingStream] = event.streams;
      if (incomingStream) {
        this.remoteStream.set(incomingStream);
        return;
      }
      const current = this.remoteStream() ?? new MediaStream();
      if (!current.getTracks().some((track) => track.id === event.track.id)) {
        this.remoteStream.set(new MediaStream([...current.getTracks(), event.track]));
      }
    };

    pc.onicecandidate = (event: RTCPeerConnectionIceEvent) => {
      if (event.candidate) {
        this.iceCandidateSubject.next(event.candidate.toJSON());
      }
    };

    pc.onconnectionstatechange = () => {
      this.peerConnectionState.set(pc.connectionState);
    };

    return pc;
  }

  private async flushPendingCandidates(pc: RTCPeerConnection): Promise<void> {
    if (this.pendingCandidates.length === 0) {
      return;
    }
    const buffered = [...this.pendingCandidates];
    this.pendingCandidates = [];
    for (const candidate of buffered) {
      await pc.addIceCandidate(new RTCIceCandidate(candidate));
    }
  }

  private async loadIceServers(): Promise<RTCIceServer[]> {
    if (this.iceServersCache) {
      return this.iceServersCache;
    }
    try {
      const config = await firstValueFrom(this.api.get<RtcConfigResponse>('/rtc-config'));
      if (config.iceServers.length > 0) {
        this.iceServersCache = config.iceServers;
        return config.iceServers;
      }
    } catch {
      // Fall back to public STUN if backend config endpoint is temporarily unreachable.
    }
    return FALLBACK_ICE_SERVERS;
  }
}

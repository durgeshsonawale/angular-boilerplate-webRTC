import { inject, Injectable, OnDestroy, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ApiService } from '../../../core/services/api.service';
import { RtcConfigResponse } from '../../video-chat/models/video-chat.models';
import {
  ParticipantSummary,
  RoomChatEntry,
  RoomClientMessage,
  RoomServerMessage,
  RoomSummary,
} from '../models/topic-rooms.models';

const FALLBACK_ICE_SERVERS: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];

/**
 * Manages a WebSocket signaling channel and multi-peer WebRTC mesh connections
 * for a topic room (up to 4 total participants).
 */
@Injectable()
export class MeshRoomService implements OnDestroy {
  private readonly api = inject(ApiService);

  readonly activeRoom = signal<RoomSummary | null>(null);
  readonly selfPeerId = signal<string | null>(null);
  readonly isHost = signal(false);
  readonly peers = signal<ParticipantSummary[]>([]);
  readonly remoteStreams = signal<Record<string, MediaStream>>({});
  readonly messages = signal<RoomChatEntry[]>([]);
  readonly roomError = signal<string | null>(null);
  readonly isConnecting = signal(false);
  readonly isScreenSharing = signal(false);
  readonly screenStream = signal<MediaStream | null>(null);
  readonly isHandRaised = signal(false);

  private socket: WebSocket | null = null;
  private peerConnections = new Map<string, RTCPeerConnection>();
  private pendingCandidates = new Map<string, RTCIceCandidateInit[]>();
  private iceServersCache: RTCIceServer[] | null = null;
  private currentLocalStream: MediaStream | null = null;
  private currentMuted = false;
  private currentCamOn = true;
  private messageCounter = 0;
  private manualLeave = false;

  joinRoom(
    roomId: string,
    displayName: string,
    localStream: MediaStream | null,
    muted: boolean,
    camOn: boolean
  ): void {
    this.leaveRoom();

    this.manualLeave = false;
    this.currentLocalStream = localStream;
    this.currentMuted = muted;
    this.currentCamOn = camOn;
    this.roomError.set(null);
    this.isConnecting.set(true);
    this.messages.set([]);

    const wsUrl = `${this.resolveWsBase()}/rooms/${encodeURIComponent(roomId)}?name=${encodeURIComponent(displayName)}`;
    const ws = new WebSocket(wsUrl);
    this.socket = ws;

    ws.onmessage = (event: MessageEvent<string>) => {
      try {
        const parsed = JSON.parse(event.data) as RoomServerMessage;
        void this.handleServerMessage(parsed);
      } catch {
        this.roomError.set('Received malformed room message from server.');
      }
    };

    ws.onerror = () => {
      if (this.socket === ws) {
        this.isConnecting.set(false);
        this.roomError.set('Unable to connect to the room signaling server.');
      }
    };

    ws.onclose = () => {
      if (this.socket === ws) {
        this.socket = null;
        this.isConnecting.set(false);
        if (!this.manualLeave && this.activeRoom()) {
          this.roomError.set('Disconnected from topic room.');
          this.cleanupConnections();
        }
      }
    };
  }

  sendChat(text: string): void {
    const trimmed = text.trim();
    if (!trimmed || !this.activeRoom()) {
      return;
    }
    this.appendMessage('me', 'You', trimmed);
    this.send({ type: 'chat', text: trimmed });
  }

  async updateLocalMedia(
    localStream: MediaStream | null,
    muted: boolean,
    camOn: boolean
  ): Promise<void> {
    this.currentLocalStream = localStream;
    this.currentMuted = muted;
    this.currentCamOn = camOn;

    if (localStream) {
      const audioTrack = localStream.getAudioTracks()[0] ?? null;
      const videoTrack =
        this.screenStream()?.getVideoTracks()[0] ?? localStream.getVideoTracks()[0] ?? null;
      await this.replaceTracksOnAllPeers(audioTrack, videoTrack);
    }

    this.broadcastMediaState();
  }

  async toggleScreenShare(): Promise<void> {
    if (this.isScreenSharing()) {
      await this.stopScreenShare();
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getDisplayMedia) {
      this.roomError.set('Screen sharing is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const screenTrack = stream.getVideoTracks()[0];
      if (!screenTrack) {
        return;
      }

      this.screenStream.set(stream);
      this.isScreenSharing.set(true);
      screenTrack.onended = () => {
        void this.stopScreenShare();
      };

      const audioTrack = this.currentLocalStream?.getAudioTracks()[0] ?? null;
      await this.replaceTracksOnAllPeers(audioTrack, screenTrack);
      this.broadcastMediaState();
    } catch {
      // User cancelled browser screen picker.
    }
  }

  toggleHandRaise(): void {
    this.isHandRaised.update((value) => !value);
    this.broadcastMediaState();
  }

  leaveRoom(): void {
    this.manualLeave = true;
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
    this.cleanupConnections();
  }

  ngOnDestroy(): void {
    this.leaveRoom();
  }

  private async stopScreenShare(): Promise<void> {
    const activeScreen = this.screenStream();
    if (activeScreen) {
      for (const track of activeScreen.getTracks()) {
        track.onended = null;
        track.stop();
      }
      this.screenStream.set(null);
    }
    this.isScreenSharing.set(false);
    const audioTrack = this.currentLocalStream?.getAudioTracks()[0] ?? null;
    const cameraTrack = this.currentLocalStream?.getVideoTracks()[0] ?? null;
    await this.replaceTracksOnAllPeers(audioTrack, cameraTrack);
    this.broadcastMediaState();
  }

  private async handleServerMessage(message: RoomServerMessage): Promise<void> {
    switch (message.type) {
      case 'room_state': {
        this.isConnecting.set(false);
        this.selfPeerId.set(message.self_peer_id);
        this.activeRoom.set(message.room);
        this.peers.set(message.peers);
        const selfSummary = message.room.participants.find(
          (p) => p.peer_id === message.self_peer_id
        );
        this.isHost.set(Boolean(selfSummary?.host));
        this.appendMessage(
          'system',
          'System',
          `Joined "${message.room.topic}" (${message.room.participant_count}/${message.room.max_participants}).`
        );
        this.broadcastMediaState();

        for (const existingPeer of message.peers) {
          const pc = await this.createPeerConnection(existingPeer.peer_id);
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          this.send({ type: 'offer', to_peer_id: existingPeer.peer_id, description: offer });
        }
        return;
      }

      case 'peer_joined': {
        this.peers.update((list) => [...list, message.peer]);
        this.activeRoom.update((room) =>
          room ? { ...room, participant_count: message.participant_count } : null
        );
        const maxCap = this.activeRoom()?.max_participants ?? 4;
        this.appendMessage(
          'system',
          'System',
          `${message.peer.name} joined (${message.participant_count}/${maxCap}).`
        );
        return;
      }

      case 'peer_left': {
        this.closePeer(message.peer_id);
        this.peers.update((list) =>
          list
            .filter((p) => p.peer_id !== message.peer_id)
            .map((p) =>
              message.new_host_peer_id && p.peer_id === message.new_host_peer_id
                ? { ...p, host: true }
                : p
            )
        );
        if (message.new_host_peer_id && message.new_host_peer_id === this.selfPeerId()) {
          this.isHost.set(true);
        }
        this.activeRoom.update((room) =>
          room ? { ...room, participant_count: message.participant_count } : null
        );
        this.appendMessage('system', 'System', `${message.name} left the room.`);
        return;
      }

      case 'peer_state': {
        this.peers.update((list) =>
          list.map((p) =>
            p.peer_id === message.peer_id
              ? {
                  ...p,
                  muted: message.muted,
                  cam_on: message.cam_on,
                  hand_raised: message.hand_raised,
                  screen_sharing: message.screen_sharing,
                }
              : p
          )
        );
        return;
      }

      case 'offer': {
        const pc =
          this.peerConnections.get(message.from_peer_id) ??
          (await this.createPeerConnection(message.from_peer_id));
        await pc.setRemoteDescription(new RTCSessionDescription(message.description));
        await this.flushCandidates(message.from_peer_id, pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.send({ type: 'answer', to_peer_id: message.from_peer_id, description: answer });
        return;
      }

      case 'answer': {
        const pc = this.peerConnections.get(message.from_peer_id);
        if (!pc) {
          return;
        }
        await pc.setRemoteDescription(new RTCSessionDescription(message.description));
        await this.flushCandidates(message.from_peer_id, pc);
        return;
      }

      case 'ice_candidate': {
        const pc = this.peerConnections.get(message.from_peer_id);
        if (!pc || !pc.remoteDescription) {
          const queue = this.pendingCandidates.get(message.from_peer_id) ?? [];
          queue.push(message.candidate);
          this.pendingCandidates.set(message.from_peer_id, queue);
          return;
        }
        await pc.addIceCandidate(new RTCIceCandidate(message.candidate));
        return;
      }

      case 'chat': {
        this.appendMessage('peer', message.sender_name, message.text);
        return;
      }

      case 'error': {
        this.isConnecting.set(false);
        this.roomError.set(message.detail);
        return;
      }
    }
  }

  private async createPeerConnection(remotePeerId: string): Promise<RTCPeerConnection> {
    this.closePeer(remotePeerId);

    const iceServers = await this.loadIceServers();
    const pc = new RTCPeerConnection({ iceServers });
    this.peerConnections.set(remotePeerId, pc);

    const activeScreen = this.screenStream();
    const activeVideoTrack =
      activeScreen?.getVideoTracks()[0] ?? this.currentLocalStream?.getVideoTracks()[0] ?? null;
    const activeAudioTrack = this.currentLocalStream?.getAudioTracks()[0] ?? null;

    if (activeAudioTrack && this.currentLocalStream) {
      pc.addTrack(activeAudioTrack, this.currentLocalStream);
    } else {
      pc.addTransceiver('audio', { direction: 'recvonly' });
    }

    if (activeVideoTrack) {
      const ownerStream = activeScreen ?? this.currentLocalStream;
      if (ownerStream) {
        pc.addTrack(activeVideoTrack, ownerStream);
      }
    } else {
      pc.addTransceiver('video', { direction: 'recvonly' });
    }

    pc.ontrack = (event: RTCTrackEvent) => {
      const [incomingStream] = event.streams;
      this.remoteStreams.update((current) => {
        if (incomingStream) {
          return { ...current, [remotePeerId]: incomingStream };
        }
        const existing = current[remotePeerId] ?? new MediaStream();
        if (existing.getTracks().some((t) => t.id === event.track.id)) {
          return current;
        }
        return {
          ...current,
          [remotePeerId]: new MediaStream([...existing.getTracks(), event.track]),
        };
      });
    };

    pc.onicecandidate = (event: RTCPeerConnectionIceEvent) => {
      if (event.candidate) {
        this.send({
          type: 'ice_candidate',
          to_peer_id: remotePeerId,
          candidate: event.candidate.toJSON(),
        });
      }
    };

    return pc;
  }

  private async replaceTracksOnAllPeers(
    audioTrack: MediaStreamTrack | null,
    videoTrack: MediaStreamTrack | null
  ): Promise<void> {
    for (const pc of this.peerConnections.values()) {
      for (const sender of pc.getSenders()) {
        if (sender.track?.kind === 'audio' && audioTrack) {
          await sender.replaceTrack(audioTrack);
        } else if (sender.track?.kind === 'video' && videoTrack) {
          await sender.replaceTrack(videoTrack);
        }
      }
    }
  }

  private async flushCandidates(peerId: string, pc: RTCPeerConnection): Promise<void> {
    const queued = this.pendingCandidates.get(peerId);
    if (!queued || queued.length === 0) {
      return;
    }
    this.pendingCandidates.delete(peerId);
    for (const candidate of queued) {
      await pc.addIceCandidate(new RTCIceCandidate(candidate));
    }
  }

  private closePeer(peerId: string): void {
    this.pendingCandidates.delete(peerId);
    const pc = this.peerConnections.get(peerId);
    if (pc) {
      pc.ontrack = null;
      pc.onicecandidate = null;
      pc.close();
      this.peerConnections.delete(peerId);
    }
    this.remoteStreams.update((current) => {
      if (!current[peerId]) {
        return current;
      }
      const next = { ...current };
      delete next[peerId];
      return next;
    });
  }

  private cleanupConnections(): void {
    for (const peerId of [...this.peerConnections.keys()]) {
      this.closePeer(peerId);
    }
    const activeScreen = this.screenStream();
    if (activeScreen) {
      for (const track of activeScreen.getTracks()) {
        track.onended = null;
        track.stop();
      }
      this.screenStream.set(null);
    }
    this.activeRoom.set(null);
    this.selfPeerId.set(null);
    this.isHost.set(false);
    this.peers.set([]);
    this.remoteStreams.set({});
    this.isConnecting.set(false);
    this.isScreenSharing.set(false);
    this.isHandRaised.set(false);
  }

  private broadcastMediaState(): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return;
    }
    this.send({
      type: 'media_state',
      muted: this.currentMuted,
      cam_on: this.currentCamOn,
      hand_raised: this.isHandRaised(),
      screen_sharing: this.isScreenSharing(),
    });
  }

  private send(message: RoomClientMessage): void {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message));
    }
  }

  private appendMessage(sender: RoomChatEntry['sender'], senderName: string, text: string): void {
    this.messageCounter += 1;
    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    this.messages.update((prev) => [
      ...prev,
      { id: `room-msg-${this.messageCounter}`, sender, senderName, text, timestamp },
    ]);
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
      // Fall back to public STUN.
    }
    return FALLBACK_ICE_SERVERS;
  }

  private resolveWsBase(): string {
    const configured = environment.wsUrl;
    if (configured.startsWith('ws://') || configured.startsWith('wss://')) {
      return configured.replace(/\/$/, '');
    }
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const path = configured.startsWith('/') ? configured : `/${configured}`;
    return `${protocol}//${window.location.host}${path.replace(/\/$/, '')}`;
  }
}

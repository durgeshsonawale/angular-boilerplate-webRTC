import { isPlatformBrowser } from '@angular/common';
import {
  DestroyRef,
  Injectable,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { PresenceStateService } from '../../../core/services/presence-state.service';
import {
  DuoPhase,
  JamFloatingReaction,
  JamPeerSummary,
  JamPlaybackSnapshot,
  JamServerMessage,
  JamSummaryResponse,
  JamWhisperItem,
} from '../models/solo-date.models';
import { MusicApiService } from './music-api.service';
import { LocalSyncSnapshot, SoloPlayerService } from './solo-player.service';

const FALLBACK_ICE_SERVERS: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];

function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return 'YO';
}

/**
 * Optional 2-person After Hours co-listen, whisper/reaction, and soft voice service.
 * Provided in root so synced music and voice persist across route switches.
 */
@Injectable({
  providedIn: 'root',
})
export class SoloJamService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly musicApi = inject(MusicApiService, { optional: true });
  private readonly player = inject(SoloPlayerService);
  private readonly presence = inject(PresenceStateService);

  readonly phase = signal<DuoPhase>('off');
  readonly jamCode = signal<string | null>(null);
  readonly jamError = signal<string | null>(null);
  readonly isBusy = signal(false);
  readonly jamSummary = signal<JamSummaryResponse | null>(null);
  readonly selfPeer = signal<JamPeerSummary | null>(null);
  readonly partner = signal<JamPeerSummary | null>(null);
  readonly latencyMs = signal<number | null>(null);
  readonly lastDjLabel = signal('SHARED DJ');
  readonly whispers = signal<JamWhisperItem[]>([]);
  readonly reactions = signal<JamFloatingReaction[]>([]);
  readonly micOn = signal(false);
  readonly duckOn = signal(true);
  readonly meSpeaking = signal(false);

  readonly partnerSpeaking = computed(() => this.partner()?.speaking ?? false);
  readonly myName = computed(() => this.presence.handle().trim() || 'you');
  readonly myInitials = computed(() => computeInitials(this.myName()));
  readonly isLive = computed(() => this.phase() === 'live');
  readonly inviteUrl = computed(() => {
    const code = this.jamCode();
    if (!code) {
      return '';
    }
    if (!isPlatformBrowser(this.platformId) || typeof window === 'undefined') {
      return `/solo?jam=${code}`;
    }
    return `${window.location.origin}/solo?jam=${encodeURIComponent(code)}`;
  });

  private socket: WebSocket | null = null;
  private peerConnection: RTCPeerConnection | null = null;
  private pendingCandidates: RTCIceCandidateInit[] = [];
  private iceServersCache: RTCIceServer[] | null = null;
  private localVoiceStream: MediaStream | null = null;
  private remoteAudioEl: HTMLAudioElement | null = null;
  private vadAudioCtx: AudioContext | null = null;
  private vadTimer: ReturnType<typeof setInterval> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private reactionCounter = 0;
  private whisperCounter = 0;
  private manualClose = false;
  private makingOffer = false;
  private forceSeekOnJoin = false;
  private serverClockOffsetMs = 0;
  private lastRemotePlayback: JamPlaybackSnapshot | null = null;
  private lastVoiceStateSent: { mic_on: boolean; speaking: boolean } | null = null;

  constructor() {
    this.player.registerLocalSyncListener((payload) => this.broadcastLocalSync(payload));
    this.destroyRef.onDestroy(() => this.closeDuo());

    effect(() => {
      const shouldDuck =
        this.phase() === 'live' &&
        this.duckOn() &&
        (this.meSpeaking() || this.partnerSpeaking());
      this.player.setVolumeDucking(shouldDuck);
    });

    if (isPlatformBrowser(this.platformId) && typeof document !== 'undefined') {
      const onVisibility = () => {
        if (!document.hidden && this.phase() === 'live' && this.lastRemotePlayback) {
          this.applyExtrapolatedSnapshot(this.lastRemotePlayback, true);
        }
      };
      document.addEventListener('visibilitychange', onVisibility);
      this.destroyRef.onDestroy(() => document.removeEventListener('visibilitychange', onVisibility));
    }
  }

  toggleInviteDrawer(): void {
    if (this.phase() === 'off') {
      void this.openInviteFlow();
      return;
    }
    if (this.phase() === 'invite' && !this.partner()) {
      this.closeDuo();
    }
  }

  async openInviteFlow(): Promise<void> {
    if (this.isBusy()) {
      return;
    }
    this.jamError.set(null);
    if (this.jamCode() && this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.phase.set(this.partner() ? 'live' : 'invite');
      return;
    }

    if (!this.musicApi) {
      this.jamError.set('Backend music service unavailable.');
      return;
    }

    this.isBusy.set(true);
    this.phase.set('invite');
    try {
      const summary = await firstValueFrom(
        this.musicApi.createJam({
          mood: this.player.selectedMood(),
          track: this.player.currentTrack(),
          playing: this.player.isPlaying(),
          position_seconds: this.player.elapsedSeconds(),
          playback_rate: this.player.playbackRate(),
          host_name: this.myName(),
        })
      );
      this.jamSummary.set(summary);
      this.jamCode.set(summary.code);
      this.whispers.set([]);
      this.connectSocket(summary.code, false);
    } catch {
      this.jamError.set('Could not create a Duo session. Check that FastAPI is running.');
      this.phase.set('off');
    } finally {
      this.isBusy.set(false);
    }
  }

  async inspectCodeForGate(rawCode: string): Promise<void> {
    const cleaned = rawCode.trim().toUpperCase();
    if (!cleaned || !this.musicApi) {
      return;
    }
    this.jamError.set(null);
    this.isBusy.set(true);
    try {
      const summary = await firstValueFrom(this.musicApi.getJam(cleaned));
      this.closeSocketAndRtcOnly();
      this.jamSummary.set(summary);
      this.jamCode.set(summary.code);
      this.phase.set('gate');
    } catch {
      this.jamError.set(`No active Duo session found for "${cleaned}".`);
      if (this.phase() === 'gate') {
        this.phase.set('off');
      }
    } finally {
      this.isBusy.set(false);
    }
  }

  unlockAndJoin(): void {
    const code = this.jamCode();
    const summary = this.jamSummary();
    if (!code) {
      return;
    }
    this.jamError.set(null);
    if (summary?.playback) {
      this.applyExtrapolatedSnapshot(summary.playback, true);
    }
    this.phase.set('live');
    this.connectSocket(code, true);
  }

  sendWhisper(rawText: string): void {
    const cleaned = rawText.trim();
    if (!cleaned || this.phase() !== 'live') {
      return;
    }
    this.appendWhisper('me', this.myName(), cleaned);
    this.sendSocket({ type: 'whisper', text: cleaned });
  }

  sendReaction(emoji: string): void {
    if (!emoji || this.phase() !== 'live') {
      return;
    }
    this.spawnReaction(emoji);
    this.sendSocket({ type: 'react', emoji });
  }

  async toggleMic(): Promise<void> {
    if (this.micOn()) {
      this.micOn.set(false);
      this.meSpeaking.set(false);
      this.localVoiceStream?.getAudioTracks().forEach((track) => {
        track.enabled = false;
      });
      this.pushVoiceState();
      return;
    }

    if (
      !isPlatformBrowser(this.platformId) ||
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      this.jamError.set('Microphone access is not available in this browser.');
      return;
    }

    try {
      if (!this.localVoiceStream) {
        this.localVoiceStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
        this.startVoiceActivityDetector(this.localVoiceStream);
      } else {
        this.localVoiceStream.getAudioTracks().forEach((track) => {
          track.enabled = true;
        });
      }

      this.micOn.set(true);
      this.jamError.set(null);
      await this.attachAudioToPeerConnection();
      this.pushVoiceState();
    } catch {
      this.micOn.set(false);
      this.jamError.set('Microphone permission was blocked.');
    }
  }

  toggleDuck(): void {
    this.duckOn.update((v) => !v);
  }

  closeDuo(): void {
    this.manualClose = true;
    this.closeSocketAndRtcOnly();
    this.stopLocalVoice();
    this.player.setVolumeDucking(false);
    this.jamCode.set(null);
    this.jamSummary.set(null);
    this.selfPeer.set(null);
    this.partner.set(null);
    this.latencyMs.set(null);
    this.lastRemotePlayback = null;
    this.whispers.set([]);
    this.reactions.set([]);
    this.lastDjLabel.set('SHARED DJ');
    this.phase.set('off');
  }

  private connectSocket(code: string, forceSeek: boolean): void {
    this.closeSocketAndRtcOnly();
    if (!isPlatformBrowser(this.platformId) || typeof WebSocket === 'undefined') {
      return;
    }

    this.manualClose = false;
    this.forceSeekOnJoin = forceSeek;
    const url = `${this.resolveWsBase()}/jam/${encodeURIComponent(code)}?name=${encodeURIComponent(this.myName())}`;
    const ws = new WebSocket(url);
    this.socket = ws;

    ws.onopen = () => {
      if (this.socket !== ws) {
        return;
      }
      this.sendPing();
      this.pingTimer = setInterval(() => this.sendPing(), 15000);
    };

    ws.onmessage = (ev: MessageEvent<string>) => {
      try {
        const msg = JSON.parse(ev.data) as JamServerMessage;
        void this.handleServerMessage(msg);
      } catch {
        // Ignore malformed server frame.
      }
    };

    ws.onerror = () => {
      if (this.socket === ws) {
        this.jamError.set('Unable to connect to the Duo sync channel.');
      }
    };

    ws.onclose = () => {
      if (this.socket === ws) {
        this.socket = null;
        this.clearPingTimer();
        if (!this.manualClose && this.phase() !== 'off') {
          this.jamError.set('Duo connection closed.');
        }
      }
    };
  }

  private async handleServerMessage(msg: JamServerMessage): Promise<void> {
    switch (msg.type) {
      case 'jam_state': {
        this.serverClockOffsetMs = msg.server_time * 1000 - Date.now();
        this.jamCode.set(msg.code);
        this.selfPeer.set({
          peer_id: msg.self_peer_id,
          name: this.myName(),
          initials: this.myInitials(),
          host: msg.peers.length === 0,
          mic_on: this.micOn(),
          speaking: this.meSpeaking(),
        });
        const existingPartner = msg.peers[0] ?? null;
        this.partner.set(existingPartner);
        this.lastRemotePlayback = msg.playback;

        if (existingPartner || this.forceSeekOnJoin) {
          this.phase.set('live');
          this.applyExtrapolatedSnapshot(msg.playback, this.forceSeekOnJoin);
          this.appendWhisper(
            'sys',
            'system',
            existingPartner
              ? `synced with ${existingPartner.name} on #${msg.code}`
              : `opened #${msg.code} · waiting for friend`
          );
          if (existingPartner) {
            await this.ensurePeerConnection();
            await this.maybeInitiateVoiceOffer();
          }
        }
        this.forceSeekOnJoin = false;
        break;
      }

      case 'jam_peer_joined': {
        this.partner.set(msg.peer);
        this.phase.set('live');
        this.lastDjLabel.set(`${this.myName().toUpperCase()} × ${msg.peer.name.toUpperCase()}`);
        this.appendWhisper('sys', 'system', `${msg.peer.name} joined the frequency`);
        this.spawnReaction('🫶');
        this.broadcastLocalSync({
          track: this.player.currentTrack(),
          mood: this.player.selectedMood(),
          playing: this.player.isPlaying(),
          positionSeconds: this.player.elapsedSeconds(),
          playbackRate: this.player.playbackRate(),
          actionLabel: 'synced session',
        });
        await this.ensurePeerConnection();
        await this.maybeInitiateVoiceOffer();
        break;
      }

      case 'jam_peer_left': {
        const prevName = this.partner()?.name ?? 'partner';
        this.partner.set(null);
        this.teardownPeerConnection();
        this.appendWhisper('sys', 'system', `${prevName} stepped away`);
        if (this.phase() === 'live') {
          this.phase.set('invite');
        }
        break;
      }

      case 'jam_sync': {
        this.serverClockOffsetMs = msg.server_time * 1000 - Date.now();
        this.lastRemotePlayback = msg.playback;
        this.lastDjLabel.set(
          msg.action_label
            ? `${msg.from_name.toUpperCase()} · ${msg.action_label.toUpperCase()}`
            : `${msg.from_name.toUpperCase()} SYNCED`
        );
        if (msg.action_label) {
          this.appendWhisper('sys', 'system', `${msg.from_name} ${msg.action_label}`);
        }
        this.applyExtrapolatedSnapshot(msg.playback, true);
        break;
      }

      case 'jam_whisper':
        this.appendWhisper('partner', msg.sender_name, msg.text);
        break;

      case 'jam_react':
        this.spawnReaction(msg.emoji);
        break;

      case 'jam_voice_state':
        this.partner.update((curr) =>
          curr && curr.peer_id === msg.peer_id
            ? { ...curr, mic_on: msg.mic_on, speaking: msg.speaking }
            : curr
        );
        break;

      case 'offer':
        await this.handleOffer(msg.description);
        break;

      case 'answer':
        await this.handleAnswer(msg.description);
        break;

      case 'ice_candidate':
        await this.handleIceCandidate(msg.candidate);
        break;

      case 'pong': {
        const now = Date.now();
        const rtt = Math.max(2, Math.round(now - msg.client_ts));
        this.latencyMs.set(Math.max(1, Math.round(rtt / 2)));
        this.serverClockOffsetMs = msg.server_time * 1000 - (msg.client_ts + rtt / 2);
        break;
      }

      case 'error':
        this.jamError.set(msg.detail);
        if (this.phase() === 'gate' || this.phase() === 'invite') {
          this.phase.set('off');
        }
        break;
    }
  }

  private applyExtrapolatedSnapshot(playback: JamPlaybackSnapshot, forceSeek: boolean): void {
    const serverNowSec = (Date.now() + this.serverClockOffsetMs) / 1000;
    const elapsedSinceUpdate =
      playback.playing && playback.updated_at > 0
        ? Math.max(0, serverNowSec - playback.updated_at) * playback.playback_rate
        : 0;
    const rawPos = playback.position_seconds + elapsedSinceUpdate;
    const maxDur = playback.track?.duration_seconds ?? 0;
    const targetPos = maxDur > 0 ? Math.min(maxDur, rawPos) : rawPos;

    this.player.applyRemoteSync({
      track: playback.track,
      mood: playback.mood,
      playing: playback.playing,
      positionSeconds: targetPos,
      playbackRate: playback.playback_rate,
      forceSeek,
    });
  }

  private broadcastLocalSync(payload: LocalSyncSnapshot): void {
    if (this.phase() !== 'live' && !(this.phase() === 'invite' && this.socket)) {
      return;
    }
    this.lastDjLabel.set(
      payload.actionLabel
        ? `YOU · ${payload.actionLabel.toUpperCase()}`
        : `YOU × ${(this.partner()?.name ?? 'FRIEND').toUpperCase()}`
    );
    if (this.phase() === 'live' && payload.actionLabel) {
      this.appendWhisper('sys', 'system', `you ${payload.actionLabel}`);
    }
    this.sendSocket({
      type: 'sync_update',
      track: payload.track,
      mood: payload.mood,
      playing: payload.playing,
      position_seconds: payload.positionSeconds,
      playback_rate: payload.playbackRate,
      action_label: payload.actionLabel,
    });
  }

  private appendWhisper(sender: JamWhisperItem['sender'], senderName: string, text: string): void {
    this.whisperCounter += 1;
    const item: JamWhisperItem = {
      id: `w-${this.whisperCounter}`,
      sender,
      senderName,
      text,
    };
    this.whispers.update((prev) => [...prev.slice(-2), item]);
  }

  private spawnReaction(emoji: string): void {
    this.reactionCounter += 1;
    const id = `r-${this.reactionCounter}`;
    const leftPercent = Math.round(18 + Math.random() * 64);
    this.reactions.update((prev) => [...prev.slice(-11), { id, emoji, leftPercent }]);
    if (isPlatformBrowser(this.platformId)) {
      setTimeout(() => {
        this.reactions.update((prev) => prev.filter((item) => item.id !== id));
      }, 1900);
    }
  }

  private async ensurePeerConnection(): Promise<RTCPeerConnection | null> {
    if (
      !isPlatformBrowser(this.platformId) ||
      typeof RTCPeerConnection === 'undefined'
    ) {
      return null;
    }
    if (this.peerConnection) {
      return this.peerConnection;
    }

    const iceServers = await this.loadIceServers();
    const pc = new RTCPeerConnection({ iceServers });
    this.peerConnection = pc;

    if (this.localVoiceStream) {
      this.localVoiceStream.getAudioTracks().forEach((track) => {
        pc.addTrack(track, this.localVoiceStream as MediaStream);
      });
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.sendSocket({
          type: 'ice_candidate',
          candidate: event.candidate.toJSON(),
        });
      }
    };

    pc.ontrack = (event) => {
      const stream = event.streams[0] ?? new MediaStream([event.track]);
      this.playRemoteVoiceStream(stream);
    };

    pc.onnegotiationneeded = async () => {
      if (!this.partner()) {
        return;
      }
      await this.createAndSendOffer(pc);
    };

    return pc;
  }

  private async attachAudioToPeerConnection(): Promise<void> {
    if (!this.localVoiceStream) {
      return;
    }
    const pc = await this.ensurePeerConnection();
    if (!pc) {
      return;
    }
    const existingSenders = pc.getSenders();
    for (const track of this.localVoiceStream.getAudioTracks()) {
      const hasTrack = existingSenders.some((s) => s.track === track);
      if (!hasTrack) {
        pc.addTrack(track, this.localVoiceStream);
      }
    }
    await this.createAndSendOffer(pc);
  }

  private async maybeInitiateVoiceOffer(): Promise<void> {
    const pc = this.peerConnection;
    const selfId = this.selfPeer()?.peer_id;
    const partnerId = this.partner()?.peer_id;
    if (!pc || !selfId || !partnerId) {
      return;
    }
    if (this.localVoiceStream && selfId < partnerId) {
      await this.createAndSendOffer(pc);
    }
  }

  private async createAndSendOffer(pc: RTCPeerConnection): Promise<void> {
    if (this.makingOffer) {
      return;
    }
    try {
      this.makingOffer = true;
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      if (pc.localDescription) {
        this.sendSocket({
          type: 'offer',
          description: pc.localDescription.toJSON(),
        });
      }
    } catch {
      // Ignore transient signaling errors.
    } finally {
      this.makingOffer = false;
    }
  }

  private async handleOffer(description: RTCSessionDescriptionInit): Promise<void> {
    const pc = await this.ensurePeerConnection();
    if (!pc) {
      return;
    }
    const selfId = this.selfPeer()?.peer_id ?? '';
    const partnerId = this.partner()?.peer_id ?? '';
    const polite = selfId > partnerId;
    const offerCollision = this.makingOffer || pc.signalingState !== 'stable';
    if (offerCollision && !polite) {
      return;
    }
    await pc.setRemoteDescription(new RTCSessionDescription(description));
    await this.flushPendingCandidates(pc);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    if (pc.localDescription) {
      this.sendSocket({
        type: 'answer',
        description: pc.localDescription.toJSON(),
      });
    }
  }

  private async handleAnswer(description: RTCSessionDescriptionInit): Promise<void> {
    const pc = this.peerConnection;
    if (!pc || pc.signalingState !== 'have-local-offer') {
      return;
    }
    await pc.setRemoteDescription(new RTCSessionDescription(description));
    await this.flushPendingCandidates(pc);
  }

  private async handleIceCandidate(candidate: RTCIceCandidateInit): Promise<void> {
    const pc = this.peerConnection;
    if (!pc || !pc.remoteDescription) {
      this.pendingCandidates.push(candidate);
      return;
    }
    try {
      await pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch {
      // Ignore stale ICE candidates.
    }
  }

  private async flushPendingCandidates(pc: RTCPeerConnection): Promise<void> {
    if (!this.pendingCandidates.length) {
      return;
    }
    const queued = [...this.pendingCandidates];
    this.pendingCandidates = [];
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore stale candidates.
      }
    }
  }

  private playRemoteVoiceStream(stream: MediaStream): void {
    if (!isPlatformBrowser(this.platformId) || typeof Audio === 'undefined') {
      return;
    }
    if (!this.remoteAudioEl) {
      this.remoteAudioEl = new Audio();
      this.remoteAudioEl.autoplay = true;
    }
    this.remoteAudioEl.srcObject = stream;
    void this.remoteAudioEl.play().catch(() => {
      // Autoplay handled on next gesture.
    });
  }

  private startVoiceActivityDetector(stream: MediaStream): void {
    this.stopVoiceActivityDetector();
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) {
      return;
    }
    try {
      const ctx = new Ctx();
      this.vadAudioCtx = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const buffer = new Uint8Array(analyser.frequencyBinCount);

      this.vadTimer = setInterval(() => {
        if (!this.micOn()) {
          if (this.meSpeaking()) {
            this.meSpeaking.set(false);
            this.pushVoiceState();
          }
          return;
        }
        analyser.getByteTimeDomainData(buffer);
        let sumSq = 0;
        for (const sample of buffer) {
          const norm = (sample - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / buffer.length);
        const speakingNow = rms > 0.032;
        if (speakingNow !== this.meSpeaking()) {
          this.meSpeaking.set(speakingNow);
          this.pushVoiceState();
        }
      }, 140);
    } catch {
      // Ignore if AudioContext cannot start.
    }
  }

  private stopVoiceActivityDetector(): void {
    if (this.vadTimer) {
      clearInterval(this.vadTimer);
      this.vadTimer = null;
    }
    if (this.vadAudioCtx) {
      void this.vadAudioCtx.close();
      this.vadAudioCtx = null;
    }
  }

  private pushVoiceState(): void {
    const mic = this.micOn();
    const speaking = mic && this.meSpeaking();
    if (
      this.lastVoiceStateSent &&
      this.lastVoiceStateSent.mic_on === mic &&
      this.lastVoiceStateSent.speaking === speaking
    ) {
      return;
    }
    this.lastVoiceStateSent = { mic_on: mic, speaking };
    this.sendSocket({ type: 'voice_state', mic_on: mic, speaking });
  }

  private stopLocalVoice(): void {
    this.stopVoiceActivityDetector();
    if (this.localVoiceStream) {
      this.localVoiceStream.getTracks().forEach((track) => track.stop());
      this.localVoiceStream = null;
    }
    this.micOn.set(false);
    this.meSpeaking.set(false);
    this.lastVoiceStateSent = null;
  }

  private teardownPeerConnection(): void {
    this.pendingCandidates = [];
    this.makingOffer = false;
    if (this.peerConnection) {
      this.peerConnection.close();
      this.peerConnection = null;
    }
    if (this.remoteAudioEl) {
      this.remoteAudioEl.pause();
      this.remoteAudioEl.srcObject = null;
      this.remoteAudioEl = null;
    }
  }

  private closeSocketAndRtcOnly(): void {
    this.clearPingTimer();
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
    this.teardownPeerConnection();
  }

  private sendPing(): void {
    this.sendSocket({ type: 'ping', client_ts: Date.now() });
  }

  private clearPingTimer(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private sendSocket(payload: Record<string, unknown>): void {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(payload));
    }
  }

  private async loadIceServers(): Promise<RTCIceServer[]> {
    if (this.iceServersCache) {
      return this.iceServersCache;
    }
    if (!this.musicApi?.getRtcConfig) {
      return FALLBACK_ICE_SERVERS;
    }
    try {
      const config = await firstValueFrom(this.musicApi.getRtcConfig());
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

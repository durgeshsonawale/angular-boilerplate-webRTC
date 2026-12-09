export type CallStatus = 'idle' | 'searching' | 'connected' | 'disconnected';

export type ChatSender = 'me' | 'stranger' | 'system';

export interface ChatMessage {
  id: string;
  sender: ChatSender;
  text: string;
  timestamp: string;
}

export interface RtcConfigResponse {
  iceServers: RTCIceServer[];
}

export interface PresenceStats {
  online_count: number;
  waiting_count: number;
}

export type ClientSignalingMessage =
  | { type: 'join'; interests: string[] }
  | { type: 'offer'; description: RTCSessionDescriptionInit }
  | { type: 'answer'; description: RTCSessionDescriptionInit }
  | { type: 'ice_candidate'; candidate: RTCIceCandidateInit }
  | { type: 'chat'; text: string }
  | { type: 'next' }
  | { type: 'leave' };

export type ServerSignalingMessage =
  | { type: 'searching' }
  | { type: 'matched'; room_id: string; initiator: boolean; shared_interests: string[] }
  | { type: 'offer'; description: RTCSessionDescriptionInit }
  | { type: 'answer'; description: RTCSessionDescriptionInit }
  | { type: 'ice_candidate'; candidate: RTCIceCandidateInit }
  | { type: 'chat'; text: string }
  | { type: 'peer_left'; reason: 'disconnected' | 'skipped' }
  | { type: 'error'; detail: string }
  | { type: 'presence'; online_count: number; waiting_count: number };

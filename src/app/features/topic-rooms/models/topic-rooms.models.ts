export type RoomVisibility = 'public' | 'private';

export interface CreateRoomPayload {
  topic: string;
  tags: string[];
  max_participants: number;
  visibility: RoomVisibility;
}

export interface ParticipantSummary {
  peer_id: string;
  name: string;
  initials: string;
  host: boolean;
  muted: boolean;
  cam_on: boolean;
  hand_raised: boolean;
  screen_sharing: boolean;
}

export interface RoomSummary {
  id: string;
  topic: string;
  tags: string[];
  max_participants: number;
  visibility: RoomVisibility;
  participant_count: number;
  participants: ParticipantSummary[];
}

export interface RoomListResponse {
  rooms: RoomSummary[];
}

export interface RoomChatEntry {
  id: string;
  sender: 'system' | 'me' | 'peer';
  senderName: string;
  text: string;
  timestamp: string;
}

export type RoomClientMessage =
  | { type: 'offer'; to_peer_id: string; description: RTCSessionDescriptionInit }
  | { type: 'answer'; to_peer_id: string; description: RTCSessionDescriptionInit }
  | { type: 'ice_candidate'; to_peer_id: string; candidate: RTCIceCandidateInit }
  | { type: 'chat'; text: string }
  | {
      type: 'media_state';
      muted: boolean;
      cam_on: boolean;
      hand_raised: boolean;
      screen_sharing: boolean;
    };

export type RoomServerMessage =
  | {
      type: 'room_state';
      self_peer_id: string;
      room: RoomSummary;
      peers: ParticipantSummary[];
    }
  | { type: 'peer_joined'; peer: ParticipantSummary; participant_count: number }
  | {
      type: 'peer_left';
      peer_id: string;
      name: string;
      participant_count: number;
      new_host_peer_id: string | null;
    }
  | {
      type: 'peer_state';
      peer_id: string;
      muted: boolean;
      cam_on: boolean;
      hand_raised: boolean;
      screen_sharing: boolean;
    }
  | { type: 'offer'; from_peer_id: string; description: RTCSessionDescriptionInit }
  | { type: 'answer'; from_peer_id: string; description: RTCSessionDescriptionInit }
  | { type: 'ice_candidate'; from_peer_id: string; candidate: RTCIceCandidateInit }
  | { type: 'chat'; from_peer_id: string; sender_name: string; text: string }
  | { type: 'error'; detail: string };

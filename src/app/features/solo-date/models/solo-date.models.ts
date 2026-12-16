export type MoodId = 'night' | 'main' | 'focus' | 'rain' | 'euphoria';

export interface MoodPreset {
  id: string;
  label: string;
  bpm_label: string;
  accent_a: string;
  accent_b: string;
  default_query: string;
}

export interface MusicTrack {
  video_id: string;
  title: string;
  artist: string;
  album?: string | null;
  genre: string;
  mood: string;
  duration_seconds: number;
  duration_label: string;
  thumbnail_url?: string | null;
  bpm: number;
  emoji: string;
}

export interface MusicMoodListResponse {
  moods: MoodPreset[];
  genres: string[];
}

export interface MusicTracksResponse {
  mood: string;
  genre: string;
  query: string;
  source: 'ytmusicapi' | 'fallback';
  tracks: MusicTrack[];
}

export interface ListenerCountResponse {
  active_listeners: number;
}

export type DuoPhase = 'off' | 'invite' | 'gate' | 'live';

export interface JamPlaybackSnapshot {
  track: MusicTrack | null;
  mood: string;
  playing: boolean;
  position_seconds: number;
  playback_rate: number;
  updated_at: number;
  updated_by?: string | null;
}

export interface JamPeerSummary {
  peer_id: string;
  name: string;
  initials: string;
  host: boolean;
  mic_on: boolean;
  speaking: boolean;
}

export interface JamSummaryResponse {
  code: string;
  participant_count: number;
  max_participants: number;
  peers: JamPeerSummary[];
  playback: JamPlaybackSnapshot;
}

export interface CreateJamPayload {
  mood: string;
  track: MusicTrack | null;
  playing: boolean;
  position_seconds: number;
  playback_rate: number;
  host_name: string | null;
}

export interface JamWhisperItem {
  id: string;
  sender: 'me' | 'partner' | 'sys';
  senderName: string;
  text: string;
}

export interface JamFloatingReaction {
  id: string;
  emoji: string;
  leftPercent: number;
}

export type JamServerMessage =
  | {
      type: 'jam_state';
      code: string;
      self_peer_id: string;
      peers: JamPeerSummary[];
      playback: JamPlaybackSnapshot;
      server_time: number;
    }
  | {
      type: 'jam_peer_joined';
      peer: JamPeerSummary;
      participant_count: number;
    }
  | {
      type: 'jam_peer_left';
      peer_id: string;
      participant_count: number;
    }
  | {
      type: 'jam_sync';
      playback: JamPlaybackSnapshot;
      from_peer_id: string;
      from_name: string;
      action_label?: string | null;
      server_time: number;
    }
  | {
      type: 'jam_whisper';
      from_peer_id: string;
      sender_name: string;
      text: string;
    }
  | {
      type: 'jam_react';
      from_peer_id: string;
      sender_name: string;
      emoji: string;
    }
  | {
      type: 'jam_voice_state';
      peer_id: string;
      mic_on: boolean;
      speaking: boolean;
    }
  | {
      type: 'offer' | 'answer';
      from_peer_id: string;
      description: RTCSessionDescriptionInit;
    }
  | {
      type: 'ice_candidate';
      from_peer_id: string;
      candidate: RTCIceCandidateInit;
    }
  | {
      type: 'pong';
      client_ts: number;
      server_time: number;
    }
  | {
      type: 'error';
      detail: string;
    };

export interface UserPlaylist {
  id: string;
  name: string;
  emoji: string;
  tracks: MusicTrack[];
  created_at: number;
  updated_at: number;
}

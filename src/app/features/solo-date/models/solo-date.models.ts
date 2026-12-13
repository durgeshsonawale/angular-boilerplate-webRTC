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

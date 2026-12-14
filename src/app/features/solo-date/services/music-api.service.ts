import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import { RtcConfigResponse } from '../../video-chat/models/video-chat.models';
import {
  CreateJamPayload,
  JamSummaryResponse,
  ListenerCountResponse,
  MusicMoodListResponse,
  MusicTracksResponse,
} from '../models/solo-date.models';

@Injectable({
  providedIn: 'root',
})
export class MusicApiService {
  private readonly api = inject(ApiService);

  getMoods(): Observable<MusicMoodListResponse> {
    return this.api.get<MusicMoodListResponse>('/music/moods');
  }

  getTracks(mood: string, genre: string, query = '', limit = 8): Observable<MusicTracksResponse> {
    return this.api.get<MusicTracksResponse>('/music/tracks', {
      mood,
      genre,
      q: query,
      limit,
    });
  }

  pingListener(clientId: string, active: boolean): Observable<ListenerCountResponse> {
    return this.api.post<ListenerCountResponse>('/music/listeners/ping', {
      client_id: clientId,
      active,
    });
  }

  createJam(payload: CreateJamPayload): Observable<JamSummaryResponse> {
    return this.api.post<JamSummaryResponse>('/jam', payload);
  }

  getJam(code: string): Observable<JamSummaryResponse> {
    return this.api.get<JamSummaryResponse>(`/jam/${encodeURIComponent(code.trim().toUpperCase())}`);
  }

  getRtcConfig(): Observable<RtcConfigResponse> {
    return this.api.get<RtcConfigResponse>('/rtc-config');
  }
}

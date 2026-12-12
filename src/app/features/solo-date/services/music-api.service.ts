import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import { MusicMoodListResponse, MusicTracksResponse } from '../models/solo-date.models';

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
}

import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import { CreateRoomPayload, RoomListResponse, RoomSummary } from '../models/topic-rooms.models';

/**
 * REST client for listing, creating, and looking up topic video rooms.
 */
@Injectable({
  providedIn: 'root',
})
export class RoomsApiService {
  private readonly api = inject(ApiService);

  listRooms(): Observable<RoomListResponse> {
    return this.api.get<RoomListResponse>('/rooms');
  }

  createRoom(payload: CreateRoomPayload): Observable<RoomSummary> {
    return this.api.post<RoomSummary>('/rooms', payload);
  }

  getRoom(roomId: string): Observable<RoomSummary> {
    return this.api.get<RoomSummary>(`/rooms/${encodeURIComponent(roomId)}`);
  }
}

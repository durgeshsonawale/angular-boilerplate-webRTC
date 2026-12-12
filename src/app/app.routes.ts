import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    title: 'peerstream · home',
    loadComponent: () =>
      import('./features/home/home.component').then((m) => m.HomeComponent),
  },
  {
    path: 'chat',
    title: 'peerstream · 1:1 vibe',
    loadComponent: () =>
      import('./features/video-chat/video-chat.component').then((m) => m.VideoChatComponent),
  },
  {
    path: 'rooms',
    title: 'peerstream · topic rooms',
    loadComponent: () =>
      import('./features/topic-rooms/topic-rooms.component').then((m) => m.TopicRoomsComponent),
  },
  {
    path: 'solo',
    title: 'peerstream · after hours',
    loadComponent: () =>
      import('./features/solo-date/solo-date.component').then((m) => m.SoloDateComponent),
  },
  {
    path: '**',
    redirectTo: '',
  },
];

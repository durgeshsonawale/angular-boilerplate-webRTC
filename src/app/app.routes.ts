import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    title: 'PeerStream | P2P Video Chat',
    loadComponent: () =>
      import('./features/home/home.component').then((m) => m.HomeComponent),
  },
  {
    path: 'chat',
    title: 'Video Room | PeerStream',
    loadComponent: () =>
      import('./features/video-chat/video-chat.component').then((m) => m.VideoChatComponent),
  },
  {
    path: 'about',
    title: 'Architecture | PeerStream',
    loadComponent: () =>
      import('./features/about/about.component').then((m) => m.AboutComponent),
  },
  {
    path: '**',
    redirectTo: '',
  },
];

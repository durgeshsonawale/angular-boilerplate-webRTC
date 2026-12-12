import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { PresenceStateService } from '../../core/services/presence-state.service';

interface PortalCard {
  id: 'vibe' | 'rooms' | 'solo';
  route: string;
  indexLabel: string;
  title: string;
  description: string;
  kbdHint?: string;
  suffix?: string;
}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomeComponent {
  private readonly router = inject(Router);
  private readonly presence = inject(PresenceStateService);

  /** Optional ?room=<id> invite query param forwarded to /rooms. */
  readonly room = input<string>();

  protected readonly onlineCount = this.presence.onlineCount;
  protected readonly pulseCount = signal(0);

  protected readonly tickerItems = [
    '01 // 1:1 RANDOM CAM',
    '#LOFI',
    'DIRECT WEBRTC P2P',
    '02 // 4-SEAT STUDIO ROOMS',
    '#CODING',
    '03 // SOLO DATE LOUNGE',
    'ZERO LOGINS',
    '#GAMING',
    'OVERLAY VIDEO CHAT',
    '#8D AUDIO',
    '60FPS MESH',
  ];

  protected readonly portalCards: readonly PortalCard[] = [
    {
      id: 'vibe',
      route: '/chat',
      indexLabel: '[01 // RANDOM PAIR]',
      title: '1:1 CAM MATCH',
      description: 'Pair by shared #vibe tags, hop straight onto cam, and skip anytime with ',
      kbdHint: 'ESC',
      suffix: '.',
    },
    {
      id: 'rooms',
      route: '/rooms',
      indexLabel: '[02 // 4-SEAT STUDIO]',
      title: 'TOPIC ROOMS (4)',
      description: 'Launch a 4-seat video table, share screen, and drop floating overlay chat.',
    },
    {
      id: 'solo',
      route: '/solo',
      indexLabel: '[03 // AFTER HOURS]',
      title: 'SOLO DATE LOUNGE',
      description: 'Dim the lights, spin mood-matched vinyls, and vibe with 8D rain audio.',
    },
  ];

  protected readonly carouselPasses = [false, true] as const;

  private readonly pointer = signal({ nx: 0, ny: 0, mx: 50, my: 50 });

  protected readonly stageTiltTransform = computed(() => {
    const { nx, ny } = this.pointer();
    return `perspective(950px) rotateX(${(-ny * 5).toFixed(2)}deg) rotateY(${(nx * 6).toFixed(2)}deg)`;
  });

  protected readonly eyeShiftTransform = computed(() => {
    const { nx, ny } = this.pointer();
    return `translate(${(nx * 2.8).toFixed(2)}px, ${(ny * 2.4).toFixed(2)}px)`;
  });

  protected readonly spotlightPos = computed(() => {
    const { mx, my } = this.pointer();
    return `${mx.toFixed(1)}% ${my.toFixed(1)}%`;
  });

  constructor() {
    effect(() => {
      const inviteRoom = this.room()?.trim();
      if (inviteRoom) {
        void this.router.navigate(['/rooms'], {
          queryParams: { room: inviteRoom },
          replaceUrl: true,
        });
      }
    });
  }

  protected onStagePointerMove(event: PointerEvent): void {
    const el = event.currentTarget as HTMLElement | null;
    if (!el) {
      return;
    }
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return;
    }
    const rx = (event.clientX - rect.left) / rect.width;
    const ry = (event.clientY - rect.top) / rect.height;
    this.pointer.set({
      nx: Math.max(-1, Math.min(1, (rx - 0.5) * 2)),
      ny: Math.max(-1, Math.min(1, (ry - 0.5) * 2)),
      mx: rx * 100,
      my: ry * 100,
    });
  }

  protected onStagePointerLeave(): void {
    this.pointer.set({ nx: 0, ny: 0, mx: 50, my: 50 });
  }

  protected triggerVibePulse(): void {
    this.pulseCount.update((c) => c + 1);
  }

  protected onPortalPointerMove(event: PointerEvent): void {
    const el = event.currentTarget as HTMLElement | null;
    if (!el) {
      return;
    }
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return;
    }
    const mx = ((event.clientX - rect.left) / rect.width) * 100;
    const my = ((event.clientY - rect.top) / rect.height) * 100;
    el.style.setProperty('--mx', `${mx.toFixed(1)}%`);
    el.style.setProperty('--my', `${my.toFixed(1)}%`);
  }
}

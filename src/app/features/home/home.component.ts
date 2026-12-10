import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { PresenceStats } from '../video-chat/models/video-chat.models';

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomeComponent {
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);

  protected readonly interestsInput = signal('');
  protected readonly onlineCount = signal<number | null>(null);

  constructor() {
    this.api
      .get<PresenceStats>('/stats')
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (stats) => this.onlineCount.set(stats.online_count),
        error: () => undefined,
      });
  }

  protected readonly highlights = [
    {
      title: 'Peer-to-Peer WebRTC',
      description:
        'Video and audio stream directly between browsers without passing through a media storage server.',
    },
    {
      title: 'Topic-Based Matching',
      description:
        'Add optional interest tags to pair with people who want to talk about the same subjects.',
    },
    {
      title: 'Group Topic Rooms (Max 4)',
      description:
        'Create a focused room for up to 4 people with topic tags, invite links, hand raise, and group chat.',
    },
    {
      title: 'Instant Skip & Text Chat',
      description:
        'Switch peers anytime with Next or Esc while chatting side-by-side in real time.',
    },
  ];

  protected onInterestsChange(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.interestsInput.set(target.value);
  }

  protected startVideoChat(event: Event): void {
    event.preventDefault();
    const cleaned = this.interestsInput()
      .split(',')
      .map((tag) => tag.trim())
      .filter((tag) => tag.length > 0)
      .join(',');

    if (cleaned) {
      void this.router.navigate(['/chat'], { queryParams: { tags: cleaned } });
      return;
    }
    void this.router.navigate(['/chat']);
  }
}

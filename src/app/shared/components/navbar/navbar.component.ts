import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { PresenceStateService } from '../../../core/services/presence-state.service';
import { SoloPlayerService } from '../../../features/solo-date/services/solo-player.service';

@Component({
  selector: 'app-navbar',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './navbar.component.html',
  styleUrl: './navbar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavbarComponent implements OnInit {
  private readonly presence = inject(PresenceStateService);
  private readonly soloPlayer = inject(SoloPlayerService);

  protected readonly onlineCount = this.presence.onlineCount;
  protected readonly handle = this.presence.handle;
  protected readonly isMusicPlaying = this.soloPlayer.isPlaying;

  ngOnInit(): void {
    this.presence.refreshStats();
  }

  protected onHandleInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.presence.setHandle(value);
  }
}

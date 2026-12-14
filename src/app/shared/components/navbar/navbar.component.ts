import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { PresenceStateService } from '../../../core/services/presence-state.service';
import { PwaStateService } from '../../../core/services/pwa-state.service';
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
  private readonly pwa = inject(PwaStateService);

  protected readonly onlineCount = this.presence.onlineCount;
  protected readonly handle = this.presence.handle;
  protected readonly isMusicPlaying = this.soloPlayer.isPlaying;
  protected readonly canInstall = this.pwa.canInstall;
  protected readonly updateAvailable = this.pwa.updateAvailable;

  ngOnInit(): void {
    this.presence.refreshStats();
  }

  protected installApp(): void {
    void this.pwa.promptInstall();
  }

  protected applyUpdate(): void {
    void this.pwa.applyUpdate();
  }

  protected onHandleInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.presence.setHandle(value);
  }
}

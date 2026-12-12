import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { PresenceStateService } from '../../../core/services/presence-state.service';

@Component({
  selector: 'app-navbar',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './navbar.component.html',
  styleUrl: './navbar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavbarComponent implements OnInit {
  private readonly presence = inject(PresenceStateService);

  protected readonly onlineCount = this.presence.onlineCount;
  protected readonly handle = this.presence.handle;

  ngOnInit(): void {
    this.presence.refreshStats();
  }

  protected onHandleInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.presence.setHandle(value);
  }
}

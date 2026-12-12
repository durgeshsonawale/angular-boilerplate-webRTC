import { isPlatformBrowser } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  PLATFORM_ID,
  inject,
  viewChild,
} from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { SoloPlayerService } from './features/solo-date/services/solo-player.service';
import { AmbientCanvasComponent } from './shared/components/ambient-canvas/ambient-canvas.component';
import { NavbarComponent } from './shared/components/navbar/navbar.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, NavbarComponent, AmbientCanvasComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppComponent implements AfterViewInit {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly soloPlayer = inject(SoloPlayerService);
  private readonly ytHostRef = viewChild<ElementRef<HTMLDivElement>>('ytHost');

  ngAfterViewInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.soloPlayer.registerHost(this.ytHostRef()?.nativeElement ?? null);
    }
  }
}

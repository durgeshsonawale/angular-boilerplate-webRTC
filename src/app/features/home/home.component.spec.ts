import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { HomeComponent } from './home.component';

describe('HomeComponent', () => {
  let fixture: ComponentFixture<HomeComponent>;
  let router: Router;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();
  });

  it('should render editorial headline, viewfinder mascot, marquee, and mode portals', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.display-headline')?.textContent).toContain('STREAM.');
    expect(el.querySelector('.viewfinder-art svg')).toBeTruthy();
    expect(el.querySelector('.vibe-marquee__track')).toBeTruthy();

    const portals = Array.from(
      el.querySelectorAll<HTMLAnchorElement>('.portal-card:not(.portal-card--clone)')
    );
    expect(portals.length).toBe(3);
    expect(portals[0].getAttribute('href')).toBe('/chat');
    expect(portals[1].getAttribute('href')).toBe('/rooms');
    expect(portals[2].getAttribute('href')).toBe('/solo');
    expect(el.querySelector('.portal-carousel__track')).toBeTruthy();
  });

  it('should update viewfinder 3D tilt transform on pointer move', () => {
    const el = fixture.nativeElement as HTMLElement;
    const hero = el.querySelector<HTMLElement>('.editorial-hero');
    const stage = el.querySelector<HTMLElement>('.viewfinder-stage');
    expect(hero).toBeTruthy();
    expect(stage).toBeTruthy();
    if (!hero || !stage) {
      return;
    }

    spyOn(hero, 'getBoundingClientRect').and.returnValue({
      left: 0,
      top: 0,
      width: 400,
      height: 200,
      right: 400,
      bottom: 200,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    hero.dispatchEvent(new PointerEvent('pointermove', { clientX: 350, clientY: 50 }));
    fixture.detectChanges();

    expect(stage.style.transform).toContain('rotateY(');
    expect(stage.style.transform).not.toContain('rotateY(0.00deg)');
  });

  it('should forward ?room= invite query params to /rooms', () => {
    const navigateSpy = spyOn(router, 'navigate').and.resolveTo(true);

    fixture.componentRef.setInput('room', 'rm-invite1');
    fixture.detectChanges();

    expect(navigateSpy).toHaveBeenCalledWith(['/rooms'], {
      queryParams: { room: 'rm-invite1' },
      replaceUrl: true,
    });
  });
});

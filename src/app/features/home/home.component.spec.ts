import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { HomeComponent } from './home.component';

describe('HomeComponent', () => {
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('should render lobby heading, show live online count, and navigate with tags', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = spyOn(router, 'navigate').and.resolveTo(true);

    const fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();

    const statsReq = httpTesting.expectOne((req) => req.url.endsWith('/api/stats'));
    statsReq.flush({ online_count: 5, waiting_count: 2 });
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain(
      'Talk to Strangers Over Direct Video'
    );
    expect(compiled.querySelector('.live-pill')?.textContent).toContain('5 ready for call');

    const input = compiled.querySelector('input') as HTMLInputElement;
    input.value = 'angular, webrtc';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const form = compiled.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));

    expect(navigateSpy).toHaveBeenCalledWith(['/chat'], {
      queryParams: { tags: 'angular,webrtc' },
    });
  });

  it('should redirect to /rooms when opened with a ?room= invite query param', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = spyOn(router, 'navigate').and.resolveTo(true);

    const fixture = TestBed.createComponent(HomeComponent);
    fixture.componentRef.setInput('room', 'rm-abc123');
    fixture.detectChanges();

    const statsReq = httpTesting.expectOne((req) => req.url.endsWith('/api/stats'));
    statsReq.flush({ online_count: 1, waiting_count: 0 });

    expect(navigateSpy).toHaveBeenCalledWith(['/rooms'], {
      queryParams: { room: 'rm-abc123' },
      replaceUrl: true,
    });
  });
});

import { TestBed } from '@angular/core/testing';
import { SwUpdate, VersionEvent } from '@angular/service-worker';
import { Subject } from 'rxjs';
import { BeforeInstallPromptEvent, PwaStateService } from './pwa-state.service';

describe('PwaStateService', () => {
  let versionUpdates$: Subject<VersionEvent>;
  let mockSwUpdate: {
    isEnabled: boolean;
    versionUpdates: Subject<VersionEvent>;
    activateUpdate: jasmine.Spy;
  };

  beforeEach(() => {
    versionUpdates$ = new Subject<VersionEvent>();
    mockSwUpdate = {
      isEnabled: true,
      versionUpdates: versionUpdates$,
      activateUpdate: jasmine.createSpy('activateUpdate').and.resolveTo(true),
    };

    TestBed.configureTestingModule({
      providers: [{ provide: SwUpdate, useValue: mockSwUpdate }],
    });
  });

  it('should capture beforeinstallprompt and clear state on accept or appinstalled', async () => {
    const service = TestBed.inject(PwaStateService);
    expect(service.canInstall()).toBeFalse();

    const promptSpy = jasmine.createSpy('prompt').and.resolveTo();
    const fakeEvent = new Event('beforeinstallprompt') as BeforeInstallPromptEvent;
    fakeEvent.prompt = promptSpy;
    fakeEvent.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' });

    window.dispatchEvent(fakeEvent);
    expect(service.canInstall()).toBeTrue();

    const accepted = await service.promptInstall();
    expect(accepted).toBeTrue();
    expect(promptSpy).toHaveBeenCalled();
    expect(service.canInstall()).toBeFalse();

    window.dispatchEvent(new Event('appinstalled'));
    expect(service.isInstalled()).toBeTrue();
  });

  it('should expose updateAvailable when SwUpdate emits VERSION_READY', () => {
    const service = TestBed.inject(PwaStateService);
    expect(service.updateAvailable()).toBeFalse();

    versionUpdates$.next({
      type: 'VERSION_READY',
      currentVersion: { hash: 'old' },
      latestVersion: { hash: 'new' },
    });

    expect(service.updateAvailable()).toBeTrue();
  });
});

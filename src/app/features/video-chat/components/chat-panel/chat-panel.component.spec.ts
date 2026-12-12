import { ComponentRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ChatPanelComponent } from './chat-panel.component';

describe('ChatPanelComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChatPanelComponent],
    }).compileComponents();
  });

  it('should disable input when not connected and emit trimmed message when connected', () => {
    const fixture = TestBed.createComponent(ChatPanelComponent);
    const componentRef: ComponentRef<ChatPanelComponent> = fixture.componentRef;
    componentRef.setInput('messages', []);
    componentRef.setInput('callStatus', 'idle');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const input = compiled.querySelector('.pill-input') as HTMLInputElement;
    expect(input.disabled).toBeTrue();

    componentRef.setInput('callStatus', 'connected');
    fixture.detectChanges();
    expect(input.disabled).toBeFalse();

    const emitted: string[] = [];
    fixture.componentInstance.sendMessage.subscribe((msg) => emitted.push(msg));

    input.value = '  Hello stranger!  ';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const form = compiled.querySelector('.chat-drawer__form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(emitted).toEqual(['Hello stranger!']);
    expect(input.value).toBe('');

    const reactBtn = compiled.querySelector('.react-chip') as HTMLButtonElement;
    reactBtn.click();
    expect(emitted.length).toBe(2);
  });
});

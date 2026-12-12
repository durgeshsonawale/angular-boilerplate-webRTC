import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { CallStatus, ChatMessage } from '../../models/video-chat.models';

@Component({
  selector: 'app-chat-panel',
  templateUrl: './chat-panel.component.html',
  styleUrl: './chat-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatPanelComponent {
  readonly messages = input.required<readonly ChatMessage[]>();
  readonly callStatus = input.required<CallStatus>();

  readonly sendMessage = output<string>();

  protected readonly draftText = signal('');
  protected readonly canSend = computed(
    () => this.callStatus() === 'connected' && this.draftText().trim().length > 0
  );

  private readonly feedRef = viewChild<ElementRef<HTMLDivElement>>('messageFeed');

  constructor() {
    effect(() => {
      this.messages();
      const feed = this.feedRef()?.nativeElement;
      if (feed) {
        queueMicrotask(() => {
          feed.scrollTop = feed.scrollHeight;
        });
      }
    });
  }

  protected onDraftInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.draftText.set(target.value);
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    const trimmed = this.draftText().trim();
    if (!trimmed || this.callStatus() !== 'connected') {
      return;
    }
    this.sendMessage.emit(trimmed);
    this.draftText.set('');
  }

  protected onQuickSend(text: string): void {
    if (this.callStatus() !== 'connected') {
      return;
    }
    this.sendMessage.emit(text);
  }
}

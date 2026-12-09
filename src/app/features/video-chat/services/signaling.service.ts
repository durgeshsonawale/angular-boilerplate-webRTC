import { Injectable, OnDestroy, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ClientSignalingMessage, ServerSignalingMessage } from '../models/video-chat.models';

export type SignalingConnectionState = 'closed' | 'connecting' | 'open';

/**
 * Manages the WebSocket signaling channel to the FastAPI /ws endpoint.
 */
@Injectable()
export class SignalingService implements OnDestroy {
  readonly connectionState = signal<SignalingConnectionState>('closed');

  private readonly messagesSubject = new Subject<ServerSignalingMessage>();
  readonly messages$ = this.messagesSubject.asObservable();

  private socket: WebSocket | null = null;
  private connectPromise: Promise<void> | null = null;
  private manualClose = false;

  connect(): Promise<void> {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }

    if (this.connectPromise) {
      return this.connectPromise;
    }

    this.connectionState.set('connecting');
    this.manualClose = false;
    const url = this.resolveWsUrl(environment.wsUrl);

    this.connectPromise = new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(url);
      this.socket = ws;

      ws.onopen = () => {
        this.connectionState.set('open');
        this.connectPromise = null;
        resolve();
      };

      ws.onmessage = (event: MessageEvent<string>) => {
        try {
          const parsed = JSON.parse(event.data) as ServerSignalingMessage;
          this.messagesSubject.next(parsed);
        } catch {
          this.messagesSubject.next({
            type: 'error',
            detail: 'Received malformed signaling message from server.',
          });
        }
      };

      ws.onerror = () => {
        if (this.connectionState() === 'connecting') {
          this.connectionState.set('closed');
          this.connectPromise = null;
          this.socket = null;
          reject(new Error('Unable to connect to signaling server.'));
        }
      };

      ws.onclose = () => {
        const wasCurrent = this.socket === ws;
        const wasOpen = this.connectionState() === 'open';
        if (wasCurrent) {
          this.socket = null;
          this.connectPromise = null;
          this.connectionState.set('closed');
          if (wasOpen && !this.manualClose) {
            this.messagesSubject.next({
              type: 'error',
              detail: 'Connection to signaling server was lost.',
            });
          }
        }
      };
    });

    return this.connectPromise;
  }

  async send(message: ClientSignalingMessage): Promise<void> {
    await this.connect();
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      throw new Error('Signaling socket is not open.');
    }
    this.socket.send(JSON.stringify(message));
  }

  sendIfConnected(message: ClientSignalingMessage): void {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message));
    }
  }

  disconnect(): void {
    this.manualClose = true;
    this.connectPromise = null;
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
    this.connectionState.set('closed');
  }

  ngOnDestroy(): void {
    this.disconnect();
    this.messagesSubject.complete();
  }

  private resolveWsUrl(configuredUrl: string): string {
    if (configuredUrl.startsWith('ws://') || configuredUrl.startsWith('wss://')) {
      return configuredUrl;
    }
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const path = configuredUrl.startsWith('/') ? configuredUrl : `/${configuredUrl}`;
    return `${protocol}//${window.location.host}${path}`;
  }
}

import { isPlatformBrowser } from '@angular/common';
import { Injectable, OnDestroy, PLATFORM_ID, inject, signal } from '@angular/core';
import { Network, type ConnectionStatus } from '@capacitor/network';
import type { PluginListenerHandle } from '@capacitor/core';

/**
 * Monitors connectivity across web browsers and Capacitor Android using @capacitor/network.
 * Falls back cleanly to navigator.onLine if running in an environment without native listeners.
 */
@Injectable({ providedIn: 'root' })
export class NetworkStatusService implements OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private listener?: PluginListenerHandle;
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private initialized = false;

  readonly isOnline = signal(true);
  readonly connectionType = signal<string>('wifi');
  readonly justReconnected = signal(false);

  initialize(): void {
    if (this.initialized || !isPlatformBrowser(this.platformId)) return;
    this.initialized = true;

    this.isOnline.set(navigator.onLine);

    void Network.getStatus()
      .then(status => this.applyStatus(status, false))
      .catch(() => {
        this.isOnline.set(navigator.onLine);
      });

    void Network.addListener('networkStatusChange', status => {
      this.applyStatus(status, true);
    })
      .then(handle => {
        this.listener = handle;
      })
      .catch(() => {
        // Fallback listeners for non-plugin browsers
        window.addEventListener('online', this.handleWindowOnline);
        window.addEventListener('offline', this.handleWindowOffline);
      });
  }

  ngOnDestroy(): void {
    clearTimeout(this.reconnectTimer);
    void this.listener?.remove();
    if (isPlatformBrowser(this.platformId)) {
      window.removeEventListener('online', this.handleWindowOnline);
      window.removeEventListener('offline', this.handleWindowOffline);
    }
  }

  private readonly handleWindowOnline = () =>
    this.applyStatus({ connected: true, connectionType: 'unknown' }, true);

  private readonly handleWindowOffline = () =>
    this.applyStatus({ connected: false, connectionType: 'none' }, true);

  private applyStatus(status: ConnectionStatus, notifyReconnect: boolean): void {
    const wasOnline = this.isOnline();
    this.isOnline.set(status.connected);
    this.connectionType.set(status.connectionType);

    if (notifyReconnect && !wasOnline && status.connected) {
      this.justReconnected.set(true);
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = setTimeout(() => this.justReconnected.set(false), 3200);
    } else if (!status.connected) {
      this.justReconnected.set(false);
    }
  }
}

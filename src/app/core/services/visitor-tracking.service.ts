import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { SupabaseService } from './supabase.service';

const CONSENT_KEY = 'ss-analytics-consent-v1';
const VISITOR_COOKIE = 'ss_visitor_id';
const CONSENT_VERSION = '2026-12-02';
const VISITOR_COOKIE_MAX_AGE = 60 * 60 * 24 * 180;

@Injectable({ providedIn: 'root' })
export class VisitorTrackingService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly router = inject(Router);
  private readonly supabase = inject(SupabaseService).client;
  private initialized = false;
  private lastTrackedPath = '';

  initialize(): void {
    if (!isPlatformBrowser(this.platformId) || this.initialized) return;
    this.initialized = true;

    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe(() => void this.trackCurrentPage());

    // Covers the initial URL only when navigation already completed. Otherwise
    // the NavigationEnd subscription records it without also counting a placeholder URL.
    if (this.router.navigated) void this.trackCurrentPage();
  }

  hasAnalyticsConsent(): boolean | null {
    if (!isPlatformBrowser(this.platformId)) return null;
    const value = window.localStorage.getItem(CONSENT_KEY);
    return value === 'accepted' ? true : value === 'declined' ? false : null;
  }

  chooseAnalytics(accepted: boolean): void {
    if (!isPlatformBrowser(this.platformId)) return;
    window.localStorage.setItem(CONSENT_KEY, accepted ? 'accepted' : 'declined');
    if (accepted) {
      if (this.hasAnalyticsConsent() === true) this.lastTrackedPath = '';
      void this.trackCurrentPage();
    } else {
      const secure = window.location.protocol === 'https:' ? '; Secure' : '';
      document.cookie = `${VISITOR_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
      this.lastTrackedPath = '';
    }
  }

  private async trackCurrentPage(): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || this.hasAnalyticsConsent() !== true) return;

    const path = this.router.url.split(/[?#]/, 1)[0] || '/';
    if (path === this.lastTrackedPath || /^\/admin(?:\/|$)/i.test(path)) return;
    this.lastTrackedPath = path;

    try {
      const visitorId = this.getOrCreateVisitorId();
      const referrerHost = this.getReferrerHost();
      const { error } = await this.supabase.from('site_visitor_events').insert({
        visitor_id: visitorId,
        page_path: path.slice(0, 500),
        referrer_host: referrerHost,
        device_type: this.getDeviceType(),
        browser_name: this.getBrowserName(),
        consent_version: CONSENT_VERSION,
      });

      if (error) throw error;
    } catch (error) {
      // Analytics must not interfere with storefront navigation or checkout enquiries.
      console.warn('Visitor analytics could not be recorded:', error);
    }
  }

  private getOrCreateVisitorId(): string {
    const existing = document.cookie
      .split('; ')
      .find((part) => part.startsWith(`${VISITOR_COOKIE}=`))
      ?.slice(VISITOR_COOKIE.length + 1);

    if (existing && /^[0-9a-f-]{36}$/i.test(existing)) return existing;

    const visitorId = globalThis.crypto?.randomUUID?.() ?? this.createUuidFallback();
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${VISITOR_COOKIE}=${visitorId}; Path=/; Max-Age=${VISITOR_COOKIE_MAX_AGE}; SameSite=Lax${secure}`;
    return visitorId;
  }

  private createUuidFallback(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
      const random = Math.floor(Math.random() * 16);
      return (character === 'x' ? random : (random & 0x3) | 0x8).toString(16);
    });
  }

  private getReferrerHost(): string | null {
    if (!document.referrer) return null;
    try {
      return new URL(document.referrer).hostname.slice(0, 255) || null;
    } catch {
      return null;
    }
  }

  private getDeviceType(): string {
    const agent = navigator.userAgent;
    if (/tablet|ipad/i.test(agent)) return 'tablet';
    if (/mobi|android/i.test(agent)) return 'mobile';
    return 'desktop';
  }

  private getBrowserName(): string {
    const agent = navigator.userAgent;
    if (/Edg\//i.test(agent)) return 'Edge';
    if (/OPR\//i.test(agent)) return 'Opera';
    if (/Firefox\//i.test(agent)) return 'Firefox';
    if (/Chrome\//i.test(agent)) return 'Chrome';
    if (/Safari\//i.test(agent)) return 'Safari';
    return 'Other';
  }
}

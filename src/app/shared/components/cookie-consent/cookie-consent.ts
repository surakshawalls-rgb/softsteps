import { isPlatformBrowser } from '@angular/common';
import { Component, OnDestroy, PLATFORM_ID, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';
import { VisitorTrackingService } from '../../../core/services/visitor-tracking.service';
import { TranslatePipe } from '../../pipes/t.pipe';

const AUTO_HIDE_MS = 2_000;
const SESSION_DISMISSED_KEY = 'softsteps.cookie.dismissed.v1';

@Component({
  selector: 'app-cookie-consent',
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  templateUrl: './cookie-consent.html',
  styleUrl: './cookie-consent.css',
})
export class CookieConsent implements OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly router = inject(Router);
  private readonly tracking = inject(VisitorTrackingService);

  readonly visible = signal(false);
  readonly isAdminRoute = signal(false);

  private openedManually = false;
  private autoHideTimer?: ReturnType<typeof setTimeout>;
  private dismissedForSession = false;

  private readonly onOpenSettingsEvent = (): void => {
    this.openSettings();
  };

  constructor() {
    if (!isPlatformBrowser(this.platformId)) return;

    window.addEventListener('softsteps:open-cookie-settings', this.onOpenSettingsEvent);

    try {
      this.dismissedForSession = sessionStorage.getItem(SESSION_DISMISSED_KEY) === '1';
    } catch {
      this.dismissedForSession = false;
    }

    this.refreshVisibility();
    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe(() => this.refreshVisibility());
  }

  ngOnDestroy(): void {
    this.clearAutoHide();
    if (isPlatformBrowser(this.platformId)) {
      window.removeEventListener('softsteps:open-cookie-settings', this.onOpenSettingsEvent);
    }
  }

  accept(): void {
    this.tracking.chooseAnalytics(true);
    this.hide(true);
  }

  reject(): void {
    this.tracking.chooseAnalytics(false);
    this.hide(true);
  }

  /** Hides the banner without granting analytics consent (GDPR-safe). */
  dismiss(): void {
    this.dismissedForSession = true;
    try {
      sessionStorage.setItem(SESSION_DISMISSED_KEY, '1');
    } catch {
      // ignore storage errors
    }
    this.hide(false);
  }

  openSettings(): void {
    this.openedManually = true;
    this.visible.set(true);
    this.clearAutoHide();
  }

  pauseAutoHide(): void {
    this.clearAutoHide();
  }

  resumeAutoHide(): void {
    if (this.visible() && !this.openedManually) {
      this.scheduleAutoHide();
    }
  }

  private refreshVisibility(): void {
    const admin = /^\/admin(?:\/|$)/i.test(this.router.url);
    this.isAdminRoute.set(admin);
    const needsDecision = this.tracking.hasAnalyticsConsent() === null && !this.dismissedForSession;
    const shouldShow = !admin && (this.openedManually || needsDecision);

    if (shouldShow && !this.visible()) {
      this.visible.set(true);
      if (!this.openedManually) {
        this.scheduleAutoHide();
      }
    } else if (!shouldShow) {
      this.visible.set(false);
      this.clearAutoHide();
    }
  }

  private scheduleAutoHide(): void {
    this.clearAutoHide();
    this.autoHideTimer = setTimeout(() => {
      if (this.visible() && !this.openedManually) {
        this.dismiss();
      }
    }, AUTO_HIDE_MS);
  }

  private clearAutoHide(): void {
    if (this.autoHideTimer) {
      clearTimeout(this.autoHideTimer);
      this.autoHideTimer = undefined;
    }
  }

  private hide(clearSession: boolean): void {
    this.clearAutoHide();
    this.openedManually = false;
    this.visible.set(false);
    if (clearSession) {
      this.dismissedForSession = true;
    }
  }
}

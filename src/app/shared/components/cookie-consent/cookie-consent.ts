import { isPlatformBrowser } from '@angular/common';
import { Component, PLATFORM_ID, inject } from '@angular/core';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';
import { VisitorTrackingService } from '../../../core/services/visitor-tracking.service';

@Component({
  selector: 'app-cookie-consent',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './cookie-consent.html',
  styleUrl: './cookie-consent.css',
})
export class CookieConsent {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly router = inject(Router);
  private readonly tracking = inject(VisitorTrackingService);

  visible = false;
  isAdminRoute = false;
  private openedManually = false;

  constructor() {
    if (!isPlatformBrowser(this.platformId)) return;
    this.refreshVisibility();
    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe(() => this.refreshVisibility());
  }

  reject(): void {
    this.tracking.chooseAnalytics(false);
    this.openedManually = false;
    this.visible = false;
  }

  openSettings(): void {
    this.openedManually = true;
    this.visible = true;
  }

  accept(): void {
    this.tracking.chooseAnalytics(true);
    this.openedManually = false;
    this.visible = false;
  }

  private refreshVisibility(): void {
    this.isAdminRoute = /^\/admin(?:\/|$)/i.test(this.router.url);
    this.visible = !this.isAdminRoute && (this.openedManually || this.tracking.hasAnalyticsConsent() === null);
  }
}

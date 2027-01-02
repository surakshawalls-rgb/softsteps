import { Component, ElementRef, OnDestroy, afterNextRender, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { I18nService, SupportedLocale } from '../../../core/services/i18n.service';
import { TranslatePipe } from '../../pipes/t.pipe';

const NEWSLETTER_KEY = 'softsteps.newsletter.v1';

@Component({
  selector: 'app-site-footer',
  imports: [RouterLink, FormsModule, TranslatePipe],
  templateUrl: './site-footer.html',
  styleUrl: './site-footer.css',
})
export class SiteFooter implements OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly i18n = inject(I18nService);

  private readonly pending = new Set<HTMLElement>();
  private footer?: HTMLElement;
  private frame = 0;
  private listening = false;

  readonly markets = ['United States', 'United Kingdom', 'European Union', 'UAE & Middle East', 'Australia', 'Canada'];
  readonly paymentBadges = ['Visa', 'Mastercard', 'Amex', 'UPI', 'Razorpay'];

  newsletterEmail = '';
  readonly newsletterSubscribed = signal(false);
  readonly newsletterError = signal('');

  private readonly onScroll = (): void => {
    if (!this.frame) {
      this.frame = requestAnimationFrame(() => {
        this.frame = 0;
        this.reveal();
      });
    }
  };

  constructor() {
    afterNextRender(() => this.setupAnimation());
  }

  onLocaleChange(code: string): void {
    this.i18n.setLocale(code as SupportedLocale);
  }

  openCookieSettings(): void {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('softsteps:open-cookie-settings'));
    }
  }

  subscribeNewsletter(): void {
    const email = this.newsletterEmail.trim().toLowerCase();
    this.newsletterError.set('');

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.newsletterError.set('Please enter a valid email address.');
      return;
    }

    try {
      const existing: string[] = JSON.parse(localStorage.getItem(NEWSLETTER_KEY) ?? '[]');
      if (!existing.includes(email)) {
        existing.push(email);
        localStorage.setItem(NEWSLETTER_KEY, JSON.stringify(existing));
      }
    } catch {
      // ignore storage errors
    }

    this.newsletterEmail = '';
    this.newsletterSubscribed.set(true);
  }

  private setupAnimation(): void {
    const footer = this.host.nativeElement.querySelector<HTMLElement>('.site-footer');

    if (!footer || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    this.footer = footer;
    footer.classList.add('anim-ready');

    footer.querySelectorAll<HTMLElement>('.rg').forEach(part => this.pending.add(part));

    window.addEventListener('scroll', this.onScroll, { passive: true });
    window.addEventListener('resize', this.onScroll, { passive: true });
    this.listening = true;

    this.reveal();
  }

  private reveal(): void {
    const footer = this.footer;
    if (!footer) return;

    const viewportBottom = window.innerHeight;
    if (footer.getBoundingClientRect().top >= viewportBottom) return;

    footer.classList.add('is-in');

    this.pending.forEach(part => {
      if (part.getBoundingClientRect().top < viewportBottom - 24) {
        part.classList.add('is-in');
        this.pending.delete(part);
      }
    });

    if (this.pending.size === 0) {
      this.stopListening();
    }
  }

  private stopListening(): void {
    if (this.listening) {
      window.removeEventListener('scroll', this.onScroll);
      window.removeEventListener('resize', this.onScroll);
      this.listening = false;
    }

    if (this.frame) {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
    }
  }

  ngOnDestroy(): void {
    this.stopListening();
  }
}

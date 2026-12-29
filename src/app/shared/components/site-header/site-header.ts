import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { CartService } from '../../../core/services/cart.service';
import { I18nService, SupportedLocale } from '../../../core/services/i18n.service';
import { TranslatePipe } from '../../pipes/t.pipe';

@Component({
  selector: 'app-site-header',
  imports: [RouterLink, RouterLinkActive, FormsModule, TranslatePipe],
  templateUrl: './site-header.html',
  styleUrl: './site-header.css',
})
export class SiteHeader {
  protected readonly cart = inject(CartService);
  protected readonly i18n = inject(I18nService);

  isMenuOpen = false;

  onLocaleChange(code: string): void {
    this.i18n.setLocale(code as SupportedLocale);
  }

  toggleMenu(): void {
    this.isMenuOpen = !this.isMenuOpen;
  }

  closeMenu(): void {
    this.isMenuOpen = false;
  }
}

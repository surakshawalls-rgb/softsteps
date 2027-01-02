import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminWhatsNew } from '../admin-page/admin-whats-new';

@Component({
  selector: 'app-admin-updates-page',
  standalone: true,
  imports: [AdminWhatsNew, RouterLink],
  template: `
    <section class="updates-page">
      <header class="page-header">
        <div>
          <a routerLink="/admin" class="back-link">← Admin overview</a>
          <p class="eyebrow">Admin workspace</p>
          <h1>Updates &amp; festivals</h1>
          <p>Upcoming festival dates and recent tools or changes for the admin workspace.</p>
        </div>
      </header>
      <app-admin-whats-new></app-admin-whats-new>
    </section>
  `,
  styles: [`
    .updates-page { display: grid; gap: 1.2rem; padding: 1rem 0 2.5rem; }
    .page-header { padding: 1.5rem clamp(1.2rem, 3vw, 2rem); border: 1px solid #e8e1d8; border-radius: 20px; background: linear-gradient(135deg, #fffdf9, #f7f2ec); }
    .back-link { display: inline-block; margin-bottom: 1rem; color: #91612e; font-size: .75rem; font-weight: 700; text-decoration: none; }
    .back-link:hover { text-decoration: underline; text-underline-offset: 3px; }
    .eyebrow { margin: 0 0 .4rem; color: #91612e; font-size: .68rem; font-weight: 700; letter-spacing: .15em; text-transform: uppercase; }
    h1 { margin: 0; color: #29231d; font-family: 'Cormorant Garamond', Georgia, serif; font-size: clamp(2rem, 4vw, 2.7rem); font-weight: 600; }
    .page-header p:last-child { margin: .55rem 0 0; color: #71685f; font-size: .85rem; }
    @media (max-width: 700px) { :host ::ng-deep .whats-new { grid-template-columns: minmax(0, 1fr); } }
  `],
})
export class AdminUpdatesPage {}

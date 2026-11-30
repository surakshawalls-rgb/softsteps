import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { Seo } from './seo';

interface PageMeta { title: string; description: string; image: string }

@Injectable()
export class CatalogTitleStrategy extends TitleStrategy {
  private readonly doc = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly seo = inject(Seo);
  private catalogue?: Promise<Record<string, PageMeta>>;
  private revision = 0;

  override async updateTitle(state: RouterStateSnapshot): Promise<void> {
    const revision = ++this.revision;
    const routeTitle = this.buildTitle(state);
    if (routeTitle) this.title.setTitle(routeTitle);
    if (!this.browser) return;
    this.catalogue ??= fetch('/seo-pages.json').then(response => response.json()).catch(() => ({}));
    const path = state.url.split(/[?#]/)[0].replace(/\/$/, '') || '/';
    const page = (await this.catalogue)[path];
    if (revision !== this.revision) return;
    if (!page) {
      this.doc.querySelector('link[rel="canonical"]')?.remove();
      this.doc.querySelectorAll('meta[property^="og:"],meta[name^="twitter:"],meta[name="description"]').forEach(tag => tag.remove());
      this.meta.updateTag({name:'robots', content:'noindex'});
      return;
    }
    this.meta.removeTag('name="robots"');
    const url = 'https://www.softstepscarpets.com' + path;
    this.title.setTitle(page.title);
    this.seo.updateDescription(page.description);
    this.seo.updateCanonicalUrl(url);
    for (const [key, value] of Object.entries({title:page.title,description:page.description,image:page.image})) {
      this.meta.updateTag({property:'og:' + key, content:value});
      this.meta.updateTag({name:'twitter:' + key, content:value});
    }
    this.meta.updateTag({property:'og:url', content:url});
    this.meta.updateTag({property:'og:type', content:'website'});
    this.meta.updateTag({property:'og:site_name', content:'Soft Steps Carpets & Rugs'});
    this.meta.updateTag({name:'twitter:card', content:'summary_large_image'});
  }
}

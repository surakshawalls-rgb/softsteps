import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CatalogQueryService } from '../../../data-access/queries/catalog/catalog-query.service';
import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ProductCard } from '../../../shared/components/product-card/product-card';
import { Collection } from '../../../shared/models/collection.model';
import { Product } from '../../../shared/models/product.model';

@Component({
  selector: 'app-collection-page',
  imports: [RouterLink, ProductCard],
  templateUrl: './collection-page.html',
  styleUrl: './collection-page.css',
})
export class CollectionPage {
  private readonly catalog = inject(CatalogQueryService);
  private readonly changes = inject(ChangeDetectorRef);
  private request = 0;
  loading = true;
  errorMessage = '';
  collections: Collection[] = [];
  selectedCollection: Collection | null = null;
  products: Product[] = [];

  constructor() {
    inject(ActivatedRoute).paramMap.pipe(takeUntilDestroyed()).subscribe(params => {
      void this.load(params.get('slug'));
    });
  }

  private async load(slug: string | null): Promise<void> {
    const request = ++this.request;
    this.loading = true;
    this.errorMessage = '';
    this.selectedCollection = null;
    this.products = [];
    try {
      if (slug) {
        const [selected, products] = await Promise.all([
          this.catalog.getCollectionBySlug(slug),
          this.catalog.getProductsByCollectionSlug(slug),
        ]);
        if (request !== this.request) return;
        this.selectedCollection = selected;
        this.products = products;
      } else {
        const rows = await this.catalog.getCollections();
        if (request === this.request) this.collections = rows;
      }
    } catch {
      if (request === this.request) this.errorMessage = 'Unable to load this catalogue page.';
    } finally {
      if (request === this.request) {
        this.loading = false;
        this.changes.markForCheck();
      }
    }
  }

  retry(): void {
    window.location.reload();
  }
}

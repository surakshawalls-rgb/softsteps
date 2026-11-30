import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CatalogQueryService } from '../../../data-access/queries/catalog/catalog-query.service';
import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ProductCard } from '../../../shared/components/product-card/product-card';
import { Category } from '../../../shared/models/category.model';
import { Product } from '../../../shared/models/product.model';

@Component({
  selector: 'app-category-page',
  imports: [RouterLink, ProductCard],
  templateUrl: './category-page.html',
  styleUrl: './category-page.css',
})
export class CategoryPage {
  private readonly catalog = inject(CatalogQueryService);
  private readonly changes = inject(ChangeDetectorRef);
  private request = 0;
  loading = true;
  errorMessage = '';
  categories: Category[] = [];
  selectedCategory: Category | null = null;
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
    this.selectedCategory = null;
    this.products = [];
    try {
      if (slug) {
        const [selected, products] = await Promise.all([
          this.catalog.getCategoryBySlug(slug),
          this.catalog.getProductsByCategorySlug(slug),
        ]);
        if (request !== this.request) return;
        this.selectedCategory = selected;
        this.products = products;
      } else {
        const rows = await this.catalog.getCategories();
        if (request === this.request) this.categories = rows;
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

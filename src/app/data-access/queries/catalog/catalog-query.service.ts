import { Injectable, inject } from '@angular/core';
import { SupabaseClientService } from '../../supabase/supabase-client.service';
import { ProductImageUrlService } from '../../supabase/product-image-url.service';
import { Product } from '../../../shared/models/product.model';
import { OfferService } from '../../../core/services/offer.service';
import { LocalCacheService } from '../../../core/services/local-cache.service';

const TAXONOMY_TTL_MS = 15 * 60 * 1000; // 15 minutes
const CATALOG_TTL_MS = 5 * 60 * 1000; // 5 minutes
const CACHE_PREFIX = 'catalog:';

@Injectable({
  providedIn: 'root',
})
export class CatalogQueryService {
  private readonly supabase = inject(SupabaseClientService).client;
  private readonly productImageUrls = inject(ProductImageUrlService);
  private readonly offers = inject(OfferService);
  private readonly cache = inject(LocalCacheService);

  /** Clears all cached catalogue entries (used by Admin refresh / after edits). */
  async invalidateCache(): Promise<void> {
    await this.cache.invalidatePrefix(CACHE_PREFIX);
  }

  /**
   * Cache-first helper backed by IndexedDB.
   * On network failure/offline, falls back to the last stale cached entry so the
   * storefront stays browsable even without connectivity.
   */
  private async cached<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
    const fullKey = `${CACHE_PREFIX}${key}`;
    const fresh = await this.cache.get<T>(fullKey, false);
    if (fresh !== null) {
      return fresh;
    }

    try {
      const value = await loader();
      await this.cache.set(fullKey, value, ttlMs);
      return value;
    } catch (error) {
      const stale = await this.cache.get<T>(fullKey, true);
      if (stale !== null) {
        return stale;
      }
      throw error;
    }
  }

  // ----------------------------------------------------------
  // CATEGORIES
  // ----------------------------------------------------------

  async getCategories() {
    return this.cached('categories:all', TAXONOMY_TTL_MS, async () => {
      const { data, error } = await this.supabase
        .from('categories')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true });

      if (error) throw error;
      return data;
    });
  }

  async getCategoryBySlug(slug: string) {
    return this.cached(`category:${slug}`, TAXONOMY_TTL_MS, async () => {
      const { data, error } = await this.supabase
        .from('categories')
        .select('*')
        .eq('slug', slug)
        .eq('is_active', true)
        .single();

      if (error) throw error;
      return data;
    });
  }

  // ----------------------------------------------------------
  // COLLECTIONS
  // ----------------------------------------------------------

  async getCollections() {
    return this.cached('collections:all', TAXONOMY_TTL_MS, async () => {
      const { data, error } = await this.supabase
        .from('collections')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true });

      if (error) throw error;
      return data;
    });
  }

  async getCollectionBySlug(slug: string) {
    return this.cached(`collection:${slug}`, TAXONOMY_TTL_MS, async () => {
      const { data, error } = await this.supabase
        .from('collections')
        .select('*')
        .eq('slug', slug)
        .eq('is_active', true)
        .single();

      if (error) throw error;
      return data;
    });
  }

  // ----------------------------------------------------------
  // MATERIALS
  // ----------------------------------------------------------

  async getMaterials() {
    return this.cached('materials:all', TAXONOMY_TTL_MS, async () => {
      const { data, error } = await this.supabase
        .from('materials')
        .select('*')
        .eq('is_active', true)
        .order('name', { ascending: true });

      if (error) throw error;
      return data;
    });
  }

  // ----------------------------------------------------------
  // PRODUCTS
  // ----------------------------------------------------------

  async getProducts(): Promise<Product[]> {
    return this.cached('products:all', CATALOG_TTL_MS, async () => {
      const { data, error } = await this.supabase
        .from('products')
        .select(`
          *,
          category:categories(*),
          material:materials(*),
          supplier:suppliers(*),
          variants:product_variants(*),
          images:product_images(*)
        `)
        .eq('status', 'active')
        .eq('verification_status', 'verified')
        .order('created_at', { ascending: false });

      if (error) throw error;
      return this.offers.applyTo(this.normalizeProducts(data as Product[] | null));
    });
  }

  async getFeaturedProducts(): Promise<Product[]> {
    return this.cached('products:featured', CATALOG_TTL_MS, async () => {
      const { data, error } = await this.supabase
        .from('products')
        .select(`
          *,
          category:categories(*),
          material:materials(*),
          variants:product_variants(*),
          images:product_images(*)
        `)
        .eq('featured', true)
        .eq('status', 'active')
        .eq('verification_status', 'verified')
        .order('created_at', { ascending: false });

      if (error) throw error;
      return this.offers.applyTo(this.normalizeProducts(data as Product[] | null));
    });
  }

  /**
   * Real active & verified products for the home page hanging rug rail.
   * Prioritises featured and best-seller rugs with photos, then falls back to the latest
   * verified catalogue items so every quick-view link always resolves to a real product page.
   */
  async getPopularProducts(limit = 6): Promise<Product[]> {
    return this.cached(`products:popular:${limit}`, CATALOG_TTL_MS, async () => {
      const { data, error } = await this.supabase
        .from('products')
        .select(`
          *,
          category:categories(*),
          material:materials(*),
          variants:product_variants(*),
          images:product_images(*)
        `)
        .eq('status', 'active')
        .eq('verification_status', 'verified')
        .order('featured', { ascending: false })
        .order('is_best_seller', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(Math.max(limit * 4, 24));

      if (error) throw error;

      const normalized = this.normalizeProducts(data as Product[] | null).filter(
        product => typeof product.slug === 'string' && product.slug.trim().length > 0,
      );

      const withImages = normalized.filter(product =>
        (product.images ?? []).some(
          image => typeof image.image_url === 'string' && image.image_url.trim().length > 0,
        ),
      );

      const picked = (withImages.length >= limit ? withImages : normalized).slice(0, limit);
      return this.offers.applyTo(picked);
    });
  }

  async getProductsByCategorySlug(slug: string): Promise<Product[]> {
    return this.cached(`products:category:${slug}`, CATALOG_TTL_MS, async () => {
      const { data, error } = await this.supabase
        .from('products')
        .select(`
          *,
          category:categories!inner(*),
          material:materials(*),
          variants:product_variants(*),
          images:product_images(*)
        `)
        .eq('category.slug', slug)
        .eq('status', 'active')
        .eq('verification_status', 'verified')
        .order('created_at', { ascending: false });

      if (error) throw error;
      return this.offers.applyTo(this.normalizeProducts(data as Product[] | null));
    });
  }

  async getProductsByCollectionSlug(slug: string): Promise<Product[]> {
    return this.cached(`products:collection:${slug}`, CATALOG_TTL_MS, async () => {
      const collection = await this.getCollectionBySlug(slug);
      const { data, error } = await this.supabase
        .from('products')
        .select(`
          *,
          category:categories(*),
          material:materials(*),
          variants:product_variants(*),
          images:product_images(*)
        `)
        .eq('collection_id', collection.id)
        .eq('status', 'active')
        .eq('verification_status', 'verified')
        .order('created_at', { ascending: false });

      if (error) throw error;
      const withOffers = await this.offers.applyTo(this.normalizeProducts(data as Product[] | null));
      return withOffers.map(product => ({ ...product, collection }));
    });
  }

  async getProductBySlug(slug: string): Promise<Product> {
    return this.cached(`product:${slug}`, CATALOG_TTL_MS, async () => {
      const { data, error } = await this.supabase
        .from('products')
        .select(`
          *,
          category:categories(*),
          material:materials(*),
          supplier:suppliers(*),
          variants:product_variants(*),
          images:product_images(*)
        `)
        .eq('slug', slug)
        .eq('status', 'active')
        .eq('verification_status', 'verified')
        .single();

      if (error) throw error;
      const [product] = await this.offers.applyTo([this.normalizeProduct(data as Product)]);
      return product;
    });
  }

  private normalizeProducts(products: Product[] | null): Product[] {
    return (products ?? []).map(product => this.normalizeProduct(product));
  }

  private normalizeProduct(product: Product): Product {
    return {
      ...product,
      images: product.images?.map(image => ({
        ...image,
        image_url: this.productImageUrls.publicUrl(image.image_url) ?? undefined,
      })),
    };
  }
}

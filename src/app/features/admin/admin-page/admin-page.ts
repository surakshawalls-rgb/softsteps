import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { formatMoney } from '../../../core/services/cart.service';
import { LocalCacheService } from '../../../core/services/local-cache.service';
import { NetworkStatusService } from '../../../core/services/network-status.service';
import { SupabaseService } from '../../../core/services/supabase.service';
import { CatalogQueryService } from '../../../data-access/queries/catalog/catalog-query.service';
import { SkeletonLoader } from '../../../shared/components/skeleton-loader/skeleton-loader';

interface AdminDestination {
  title: string;
  description: string;
  route: string;
  label: string;
}

interface DashboardMetrics {
  productsCount: number;
  activeOffersCount: number;
  openEnquiriesCount: number;
  ordersCount: number;
  ordersRevenue: number;
  updatedAt: string;
}

const KPI_CACHE_KEY = 'admin:dashboard_metrics';
const KPI_TTL_MS = 2 * 60 * 1000;

@Component({
  selector: 'app-admin-page',
  standalone: true,
  imports: [RouterLink, SkeletonLoader],
  templateUrl: './admin-page.html',
  styleUrl: './admin-page.css',
})
export class AdminPage implements OnInit {
  private readonly supabase = inject(SupabaseService).client;
  private readonly catalogQuery = inject(CatalogQueryService);
  protected readonly cache = inject(LocalCacheService);
  protected readonly network = inject(NetworkStatusService);

  readonly loadingMetrics = signal(true);
  readonly clearingCache = signal(false);
  readonly cacheToast = signal('');
  readonly metrics = signal<DashboardMetrics>({
    productsCount: 0,
    activeOffersCount: 0,
    openEnquiriesCount: 0,
    ordersCount: 0,
    ordersRevenue: 0,
    updatedAt: '',
  });

  readonly destinations: AdminDestination[] = [
    {
      title: 'Orders & fulfilment',
      description: 'Review paid Razorpay orders, update statuses, and add courier tracking numbers.',
      route: '/admin/orders',
      label: 'Manage orders',
    },
    {
      title: 'Customer enquiries',
      description: 'Review custom requirements, customer details and uploaded reference images.',
      route: '/admin/requirements',
      label: 'View enquiries',
    },
    {
      title: 'Communications',
      description: 'Send B2B buyer emails with attachments, order updates, and WhatsApp outreach.',
      route: '/admin/communications',
      label: 'Open composer',
    },
    {
      title: 'Website analytics',
      description: 'See consented visits, page views and visitor activity.',
      route: '/admin/analytics',
      label: 'View analytics',
    },
    {
      title: 'Updates & festivals',
      description: 'Review recent admin updates and upcoming festival dates.',
      route: '/admin/updates',
      label: 'View updates',
    },
    {
      title: 'Product catalogue',
      description: 'Manage products, images, inventory and bulk updates.',
      route: '/admin/products',
      label: 'Manage products',
    },
    {
      title: 'Offers & sales',
      description: 'Create promotions, schedule offers and manage festival sales.',
      route: '/admin/offers',
      label: 'Manage offers',
    },
  ];

  ngOnInit(): void {
    void this.cache.refreshStats();
    void this.loadMetrics(false);
  }

  money(val: number): string {
    return formatMoney(val, 'INR');
  }

  async loadMetrics(forceRefresh: boolean): Promise<void> {
    this.loadingMetrics.set(true);

    if (!forceRefresh) {
      const cached = await this.cache.get<DashboardMetrics>(KPI_CACHE_KEY, false);
      if (cached) {
        this.metrics.set(cached);
        this.loadingMetrics.set(false);
        return;
      }
    }

    try {
      const [productsRes, offersRes, enquiriesRes, ordersRes] = await Promise.allSettled([
        this.supabase
          .from('products')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'active')
          .eq('verification_status', 'verified'),
        this.supabase
          .from('product_offers')
          .select('id', { count: 'exact', head: true })
          .eq('is_active', true),
        this.supabase
          .from('custom_requirement_submissions')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'new'),
        this.supabase
          .from('orders')
          .select('total_amount, order_status'),
      ]);

      const ordersRows =
        ordersRes.status === 'fulfilled' && Array.isArray(ordersRes.value.data)
          ? ordersRes.value.data
          : [];

      const revenue = ordersRows
        .filter(row => row['order_status'] !== 'cancelled')
        .reduce((sum, row) => sum + Number(row['total_amount'] || 0), 0);

      const fresh: DashboardMetrics = {
        productsCount: productsRes.status === 'fulfilled' ? productsRes.value.count ?? 0 : 0,
        activeOffersCount: offersRes.status === 'fulfilled' ? offersRes.value.count ?? 0 : 0,
        openEnquiriesCount: enquiriesRes.status === 'fulfilled' ? enquiriesRes.value.count ?? 0 : 0,
        ordersCount: ordersRows.length,
        ordersRevenue: revenue,
        updatedAt: new Date().toISOString(),
      };

      this.metrics.set(fresh);
      await this.cache.set(KPI_CACHE_KEY, fresh, KPI_TTL_MS);
    } catch {
      const stale = await this.cache.get<DashboardMetrics>(KPI_CACHE_KEY, true);
      if (stale) this.metrics.set(stale);
    } finally {
      this.loadingMetrics.set(false);
      void this.cache.refreshStats();
    }
  }

  async refreshAllCache(): Promise<void> {
    this.clearingCache.set(true);
    this.cacheToast.set('');
    try {
      await this.catalogQuery.invalidateCache();
      await this.cache.remove(KPI_CACHE_KEY);
      await this.loadMetrics(true);
      this.cacheToast.set('Cache cleared & fresh data synced.');
      setTimeout(() => this.cacheToast.set(''), 3200);
    } finally {
      this.clearingCache.set(false);
    }
  }
}

import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { formatMoney } from '../../../core/services/cart.service';
import { SupabaseService } from '../../../core/services/supabase.service';
import { ORDER_STATUS_META, OrderStatus } from '../../../shared/models/order.model';
import { SkeletonLoader } from '../../../shared/components/skeleton-loader/skeleton-loader';

interface AdminOrderItem {
  product_code: string;
  product_name: string;
  size: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

interface AdminOrderRow {
  id: string;
  order_number: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  shipping_address: {
    addressLine1?: string;
    addressLine2?: string;
    city?: string;
    stateOrProvince?: string;
    postalCode?: string;
    countryName?: string;
    companyName?: string;
    taxId?: string;
  } | null;
  currency: string;
  subtotal: number;
  discount_total: number;
  total_amount: number;
  payment_status: string;
  order_status: OrderStatus;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  tracking_number: string | null;
  courier_name: string | null;
  estimated_delivery: string | null;
  order_notes: string | null;
  created_at: string;
  items: AdminOrderItem[];
}

@Component({
  selector: 'app-admin-orders-page',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink, SkeletonLoader],
  template: `
    <section class="orders-admin">
      <header class="page-header">
        <div>
          <a routerLink="/admin" class="back-link">← Admin overview</a>
          <p class="eyebrow">Orders &amp; Fulfilment</p>
          <h1>Customer orders</h1>
          <p class="sub">Review Razorpay-verified orders, update production stages, and share courier tracking numbers.</p>
        </div>
        <button type="button" class="refresh-btn" (click)="load()" [disabled]="loading">
          {{ loading ? 'Refreshing…' : 'Refresh' }}
        </button>
      </header>

      <div class="kpi-row">
        <div class="kpi">
          <span>Total orders</span>
          <strong>{{ orders.length }}</strong>
        </div>
        <div class="kpi">
          <span>Paid revenue</span>
          <strong>{{ money(totalRevenue, 'INR') }}</strong>
        </div>
        <div class="kpi">
          <span>To fulfil</span>
          <strong>{{ pendingCount }}</strong>
        </div>
        <div class="kpi">
          <span>Shipped / Delivered</span>
          <strong>{{ fulfilledCount }}</strong>
        </div>
      </div>

      <div class="toolbar">
        <input
          type="search"
          [(ngModel)]="search"
          placeholder="Search order ID, buyer name, email, country, or payment ID…"
          class="search-input"
        />
        <div class="filter-pills">
          <button type="button" [class.active]="statusFilter === 'all'" (click)="statusFilter = 'all'">All</button>
          @for (st of statusOptions; track st.value) {
            <button type="button" [class.active]="statusFilter === st.value" (click)="statusFilter = st.value">
              {{ st.label }}
            </button>
          }
        </div>
      </div>

      @if (error) {
        <div class="alert error" role="alert">{{ error }}</div>
      }
      @if (toast) {
        <div class="alert ok" role="status">{{ toast }}</div>
      }

      @if (loading) {
        <app-skeleton-loader variant="order-list" [count]="4"></app-skeleton-loader>
      } @else if (filteredOrders.length === 0) {
        <div class="state">No matching orders found.</div>
      } @else {
        <div class="order-list">
          @for (order of filteredOrders; track order.id) {
            <article class="order-card">
              <div class="order-head" (click)="toggleExpand(order)">
                <div class="head-meta">
                  <div>
                    <small>Order ID</small>
                    <strong class="mono">{{ order.order_number }}</strong>
                  </div>
                  <div>
                    <small>Customer</small>
                    <strong>{{ order.customer_name }}</strong>
                    <span class="muted">{{ order.customer_email }}</span>
                  </div>
                  <div>
                    <small>Destination</small>
                    <strong>{{ order.shipping_address?.city || '—' }}, {{ order.shipping_address?.countryName || '—' }}</strong>
                  </div>
                  <div>
                    <small>Total</small>
                    <strong>{{ money(order.total_amount, order.currency) }}</strong>
                  </div>
                  <div>
                    <small>Date</small>
                    <strong>{{ order.created_at | date: 'mediumDate' }}</strong>
                  </div>
                </div>
                <div class="head-right">
                  <span class="status-pill" [attr.data-tone]="tone(order.order_status)">
                    {{ label(order.order_status) }}
                  </span>
                  <span class="chevron">{{ expandedId === order.id ? '▲' : '▼' }}</span>
                </div>
              </div>

              @if (expandedId === order.id) {
                <div class="order-detail">
                  <div class="detail-cols">
                    <div>
                      <h3>Shipping Address</h3>
                      <p><strong>{{ order.customer_name }}</strong></p>
                      @if (order.shipping_address?.companyName) {
                        <p>{{ order.shipping_address?.companyName }}</p>
                      }
                      <p>{{ order.shipping_address?.addressLine1 }} {{ order.shipping_address?.addressLine2 }}</p>
                      <p>{{ order.shipping_address?.city }}, {{ order.shipping_address?.stateOrProvince }} {{ order.shipping_address?.postalCode }}</p>
                      <p><strong>{{ order.shipping_address?.countryName }}</strong></p>
                      <p class="muted">{{ order.customer_phone }} · {{ order.customer_email }}</p>
                      @if (order.shipping_address?.taxId) {
                        <p class="muted">Tax / GST / VAT: {{ order.shipping_address?.taxId }}</p>
                      }
                      @if (order.razorpay_payment_id) {
                        <p class="muted mono">Payment: {{ order.razorpay_payment_id }}</p>
                      }
                      @if (order.order_notes) {
                        <p class="note"><strong>Notes:</strong> {{ order.order_notes }}</p>
                      }

                      <div class="msg-links">
                        <a
                          routerLink="/admin/communications"
                          [queryParams]="{
                            channel: 'email',
                            template: order.order_status === 'shipped' ? 'shipping-dispatch-update' : 'order-status-update',
                            name: order.customer_name,
                            to: order.customer_email,
                            phone: order.customer_phone,
                            order: order.order_number,
                            tracking: order.tracking_number || undefined,
                            courier: order.courier_name || undefined
                          }"
                          class="chip-link primary"
                        >
                          Email Buyer →
                        </a>
                        <a
                          routerLink="/admin/communications"
                          [queryParams]="{
                            channel: 'whatsapp',
                            template: order.order_status === 'shipped' ? 'shipping-dispatch-update' : 'order-status-update',
                            name: order.customer_name,
                            phone: order.customer_phone,
                            order: order.order_number,
                            tracking: order.tracking_number || undefined,
                            courier: order.courier_name || undefined
                          }"
                          class="chip-link"
                        >
                          WhatsApp Buyer →
                        </a>
                      </div>
                    </div>

                    <div class="fulfil-box">
                      <h3>Update Fulfilment &amp; Tracking</h3>
                      <label>
                        Order status
                        <select [(ngModel)]="draftStatus">
                          @for (st of statusOptions; track st.value) {
                            <option [value]="st.value">{{ st.label }}</option>
                          }
                        </select>
                      </label>
                      <label>
                        Courier partner
                        <input type="text" [(ngModel)]="draftCourier" placeholder="e.g. DHL Express, FedEx, BlueDart" />
                      </label>
                      <label>
                        Tracking number
                        <input type="text" [(ngModel)]="draftTracking" placeholder="AWB / Tracking ID" />
                      </label>
                      <label>
                        Estimated delivery
                        <input type="text" [(ngModel)]="draftEta" placeholder="e.g. 12–18 business days" />
                      </label>
                      <button type="button" class="save-btn" (click)="saveFulfilment(order)" [disabled]="saving">
                        {{ saving ? 'Saving…' : 'Save status & tracking' }}
                      </button>
                    </div>
                  </div>

                  @if (order.items.length) {
                    <div class="items-wrap">
                      <h3>Ordered Items ({{ order.items.length }})</h3>
                      <table>
                        <thead>
                          <tr>
                            <th>Product</th>
                            <th>Code</th>
                            <th>Size</th>
                            <th class="num">Qty</th>
                            <th class="num">Line Total</th>
                          </tr>
                        </thead>
                        <tbody>
                          @for (it of order.items; track it.product_code + it.size) {
                            <tr>
                              <td>{{ it.product_name }}</td>
                              <td class="mono">{{ it.product_code }}</td>
                              <td>{{ it.size }}</td>
                              <td class="num">{{ it.quantity }}</td>
                              <td class="num"><strong>{{ money(it.line_total, order.currency) }}</strong></td>
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  }
                </div>
              }
            </article>
          }
        </div>
      }
    </section>
  `,
  styles: [`
    .orders-admin { display: grid; gap: 1.25rem; padding: 1rem 0 2.5rem; color: #29231d; }
    .page-header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 1rem; padding: 1.6rem clamp(1.2rem, 3vw, 2rem); border: 1px solid #e8e1d8; border-radius: 20px; background: #fffdf9; }
    .back-link { display: inline-block; margin-bottom: .5rem; color: #91612e; font-size: .78rem; font-weight: 700; text-decoration: none; }
    .eyebrow { margin: 0 0 .35rem; color: #91612e; font-size: .7rem; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; }
    h1 { margin: 0; font-family: 'Cormorant Garamond', Georgia, serif; font-size: clamp(2rem, 3.6vw, 2.8rem); line-height: 1.05; }
    .sub { margin: .45rem 0 0; color: #71685f; font-size: .88rem; }
    .refresh-btn { min-height: 40px; padding: 0 18px; border: 1px solid #d5ccbd; border-radius: 999px; background: #fff; font-size: .78rem; font-weight: 700; cursor: pointer; }
    .kpi-row { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .85rem; }
    .kpi { display: grid; gap: .25rem; padding: 1.1rem 1.25rem; border: 1px solid #e8e1d8; border-radius: 16px; background: #fff; }
    .kpi span { color: #7a6f67; font-size: .72rem; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; }
    .kpi strong { font-family: 'Cormorant Garamond', Georgia, serif; font-size: 1.9rem; line-height: 1.1; }
    .toolbar { display: grid; gap: .75rem; }
    .search-input { width: 100%; min-height: 44px; padding: 0 14px; border: 1px solid #d8cfbf; border-radius: 12px; background: #fff; font-size: .88rem; }
    .filter-pills { display: flex; flex-wrap: wrap; gap: 6px; }
    .filter-pills button { padding: 6px 13px; border: 1px solid #ded6c8; border-radius: 999px; background: #fff; color: #514a41; font-size: .74rem; font-weight: 600; cursor: pointer; }
    .filter-pills button.active { border-color: #29231d; background: #29231d; color: #fffdf9; }
    .alert { padding: 12px 16px; border-radius: 12px; font-size: .86rem; }
    .alert.error { background: #fef2f2; border: 1px solid #f5c2c0; color: #7f1d1d; }
    .alert.ok { background: #edf7ef; border: 1px solid #b9dfc2; color: #1f4b2c; }
    .state { padding: 2.5rem; text-align: center; border: 1px dashed #d8cfbf; border-radius: 16px; background: #fffdf9; color: #71685f; }
    .order-list { display: grid; gap: .9rem; }
    .order-card { overflow: hidden; border: 1px solid #e6dfd3; border-radius: 16px; background: #fff; }
    .order-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 1rem; padding: 1rem 1.25rem; cursor: pointer; background: #faf6ef; }
    .order-head:hover { background: #f4ede1; }
    .head-meta { display: flex; flex-wrap: wrap; gap: 10px 26px; }
    .head-meta > div { display: grid; gap: 2px; font-size: .84rem; }
    .head-meta small { color: #7a6f67; font-size: .68rem; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; }
    .head-right { display: flex; align-items: center; gap: 12px; }
    .status-pill { padding: 4px 12px; border-radius: 999px; background: #eef5ef; color: #2f5a3a; font-size: .72rem; font-weight: 700; }
    .status-pill[data-tone='gold'] { background: #fbf3e4; color: #8a5e27; }
    .status-pill[data-tone='blue'] { background: #e9f2fc; color: #1f4f82; }
    .status-pill[data-tone='red'] { background: #fdecec; color: #991b1b; }
    .chevron { color: #8a8075; font-size: .7rem; }
    .order-detail { display: grid; gap: 1.2rem; padding: 1.25rem; border-top: 1px solid #e6dfd3; }
    .detail-cols { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.5rem; }
    .order-detail h3 { margin: 0 0 .7rem; font-family: 'Cormorant Garamond', Georgia, serif; font-size: 1.35rem; }
    .order-detail p { margin: 0 0 4px; font-size: .85rem; line-height: 1.45; }
    .muted { color: #777066; font-size: .78rem; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .note { margin-top: 8px; padding: 8px 10px; border-left: 3px solid #b98a4f; background: #fcf7ee; font-size: .8rem; }
    .msg-links { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
    .chip-link { display: inline-flex; align-items: center; min-height: 36px; padding: 0 14px; border: 1px solid rgba(41,37,31,.2); border-radius: 999px; color: #29231d; font-size: .73rem; font-weight: 700; text-decoration: none; }
    .chip-link.primary { background: #29231d; border-color: #29231d; color: #fffdf9; }
    .fulfil-box { display: grid; gap: .65rem; padding: 1rem; border: 1px solid #e8e1d8; border-radius: 14px; background: #fcfaf5; }
    .fulfil-box label { display: grid; gap: 4px; font-size: .72rem; font-weight: 700; text-transform: uppercase; letter-spacing: .05em; color: #514a41; }
    .fulfil-box input, .fulfil-box select { min-height: 40px; padding: 0 11px; border: 1px solid #d5ccbd; border-radius: 10px; background: #fff; font: inherit; font-weight: 500; text-transform: none; letter-spacing: 0; }
    .save-btn { min-height: 42px; border: 0; border-radius: 999px; background: #29231d; color: #fffdf9; font-size: .78rem; font-weight: 700; cursor: pointer; margin-top: 4px; }
    .save-btn:hover:not(:disabled) { background: #91612e; }
    .items-wrap table { width: 100%; border-collapse: collapse; font-size: .83rem; }
    .items-wrap th { text-align: left; padding: 8px 10px; border-bottom: 1px solid #d8cfbf; color: #6e665c; font-size: .7rem; text-transform: uppercase; letter-spacing: .06em; }
    .items-wrap td { padding: 9px 10px; border-bottom: 1px solid #f0eae0; }
    .items-wrap .num { text-align: right; font-variant-numeric: tabular-nums; }
    @media (max-width: 820px) {
      .kpi-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .detail-cols { grid-template-columns: 1fr; }
    }
  `],
})
export class AdminOrdersPage implements OnInit {
  private readonly supabase = inject(SupabaseService).client;
  private readonly cdr = inject(ChangeDetectorRef);

  orders: AdminOrderRow[] = [];
  loading = true;
  saving = false;
  error = '';
  toast = '';
  search = '';
  statusFilter: 'all' | OrderStatus = 'all';

  expandedId: string | null = null;
  draftStatus: OrderStatus = 'confirmed';
  draftCourier = '';
  draftTracking = '';
  draftEta = '';

  readonly statusOptions: { value: OrderStatus; label: string }[] = [
    { value: 'confirmed', label: 'Order Confirmed' },
    { value: 'crafting', label: 'Crafting & Preparing' },
    { value: 'quality_check', label: 'Quality Inspection' },
    { value: 'shipped', label: 'Shipped Worldwide' },
    { value: 'delivered', label: 'Delivered' },
    { value: 'cancelled', label: 'Cancelled' },
  ];

  ngOnInit(): void {
    void this.load();
  }

  get filteredOrders(): AdminOrderRow[] {
    const q = this.search.trim().toLowerCase();
    return this.orders.filter(order => {
      if (this.statusFilter !== 'all' && order.order_status !== this.statusFilter) return false;
      if (!q) return true;
      const hay = [
        order.order_number,
        order.customer_name,
        order.customer_email,
        order.razorpay_payment_id ?? '',
        order.shipping_address?.countryName ?? '',
        order.shipping_address?.city ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }

  get totalRevenue(): number {
    return this.orders
      .filter(o => o.order_status !== 'cancelled')
      .reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
  }

  get pendingCount(): number {
    return this.orders.filter(o =>
      ['confirmed', 'crafting', 'quality_check'].includes(o.order_status),
    ).length;
  }

  get fulfilledCount(): number {
    return this.orders.filter(o => ['shipped', 'delivered'].includes(o.order_status)).length;
  }

  money(val: number, currency: string): string {
    return formatMoney(Number(val || 0), currency || 'INR');
  }

  label(status: OrderStatus): string {
    return ORDER_STATUS_META[status]?.label ?? status;
  }

  tone(status: OrderStatus): string {
    return ORDER_STATUS_META[status]?.tone ?? 'green';
  }

  toggleExpand(order: AdminOrderRow): void {
    if (this.expandedId === order.id) {
      this.expandedId = null;
      return;
    }
    this.expandedId = order.id;
    this.draftStatus = order.order_status;
    this.draftCourier = order.courier_name ?? '';
    this.draftTracking = order.tracking_number ?? '';
    this.draftEta = order.estimated_delivery ?? '';
  }

  async load(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      const { data, error } = await this.supabase
        .from('orders')
        .select('*, items:order_items(product_code, product_name, size, quantity, unit_price, line_total)')
        .order('created_at', { ascending: false })
        .limit(100);

      if (error) throw error;
      this.orders = (data ?? []) as AdminOrderRow[];
    } catch (err) {
      this.error = err instanceof Error ? err.message : 'Unable to load orders.';
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  async saveFulfilment(order: AdminOrderRow): Promise<void> {
    this.saving = true;
    this.error = '';
    this.toast = '';

    try {
      const statusChanged = order.order_status !== this.draftStatus;
      const { error } = await this.supabase
        .from('orders')
        .update({
          order_status: this.draftStatus,
          courier_name: this.draftCourier.trim() || null,
          tracking_number: this.draftTracking.trim() || null,
          estimated_delivery: this.draftEta.trim() || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', order.id);

      if (error) throw error;

      if (statusChanged) {
        const meta = ORDER_STATUS_META[this.draftStatus];
        const desc =
          this.draftStatus === 'shipped' && this.draftTracking.trim()
            ? `Dispatched via ${this.draftCourier.trim() || 'Courier'} (Tracking: ${this.draftTracking.trim()}).`
            : `Order moved to ${meta.label}.`;
        // Best-effort event append (requires admin insert policy migration 202612300003).
        await this.supabase.from('order_status_events').insert({
          order_id: order.id,
          status: this.draftStatus,
          title: meta.label,
          description: desc,
        });
      }

      order.order_status = this.draftStatus;
      order.courier_name = this.draftCourier.trim() || null;
      order.tracking_number = this.draftTracking.trim() || null;
      order.estimated_delivery = this.draftEta.trim() || null;

      this.toast = `Updated ${order.order_number} to "${this.label(order.order_status)}".`;
      setTimeout(() => {
        this.toast = '';
        this.cdr.markForCheck();
      }, 4000);
    } catch (err) {
      this.error = err instanceof Error ? err.message : 'Unable to update order.';
    } finally {
      this.saving = false;
      this.cdr.markForCheck();
    }
  }
}

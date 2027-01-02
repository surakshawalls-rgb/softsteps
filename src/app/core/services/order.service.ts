import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';

import { SavedAddress } from '../../shared/models/address.model';
import { CartItem } from '../../shared/models/cart.model';
import {
  CustomerOrder,
  OrderStatus,
  OrderTimelineEvent,
  cartItemsToOrderLines,
} from '../../shared/models/order.model';
import { SupabaseService } from './supabase.service';

const ORDERS_STORAGE_KEY = 'softsteps.orders.v1';

export interface RecordOrderPayload {
  orderNumber: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  verifiedAt: string;
  currency: string;
  subtotal: number;
  subtotalBeforeOffers: number;
  offerSavings: number;
  shippingFee: number;
  totalAmount: number;
  items: CartItem[];
  shippingAddress: SavedAddress;
  orderNotes?: string;
}

function buildInitialEvents(createdAt: string): OrderTimelineEvent[] {
  return [
    {
      status: 'confirmed',
      title: 'Order Submitted & Payment Verified',
      description: 'Your payment has been confirmed via Razorpay and your order is logged with our Bhadohi studio.',
      timestamp: createdAt,
      completed: true,
      current: true,
    },
    {
      status: 'crafting',
      title: 'Crafting & Preparation',
      description: 'Our master artisans verify weave, pile height, size specification, and prepare your rug(s).',
      timestamp: '',
      completed: false,
      current: false,
    },
    {
      status: 'quality_check',
      title: 'Quality Inspection & Export Packing',
      description: 'Moisture-proof rolling, export documentation, and final visual inspection.',
      timestamp: '',
      completed: false,
      current: false,
    },
    {
      status: 'shipped',
      title: 'Dispatched for Delivery',
      description: 'Handed over to our domestic or international courier partner with live tracking number.',
      timestamp: '',
      completed: false,
      current: false,
    },
    {
      status: 'delivered',
      title: 'Delivered',
      description: 'Signed and received at your delivery address.',
      timestamp: '',
      completed: false,
      current: false,
    },
  ];
}

function estimateDeliveryLabel(countryCode: string): string {
  if (countryCode === 'IN') {
    return '7–14 business days across India';
  }
  return '12–21 business days (international insured export)';
}

/**
 * Stores verified orders locally for instant Order Confirmation, Receipt Printing,
 * "My Orders" history, and Order Tracking — and syncs best-effort to Supabase when the
 * `orders` table is available on the connected project.
 */
@Injectable({ providedIn: 'root' })
export class OrderService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly supabase = inject(SupabaseService).client;
  private readonly list = signal<CustomerOrder[]>(this.load());

  readonly orders = this.list.asReadonly();
  readonly count = computed(() => this.list().length);
  readonly latestOrder = computed(() => this.list()[0] ?? null);

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      window.addEventListener('storage', event => {
        if (event.key === ORDERS_STORAGE_KEY) {
          this.list.set(this.load());
        }
      });
    }
  }

  recordConfirmedOrder(payload: RecordOrderPayload): CustomerOrder {
    const orderLines = cartItemsToOrderLines(payload.items);
    const itemCount = orderLines.reduce((sum, line) => sum + line.quantity, 0);
    const phone = `${payload.shippingAddress.phoneCountryCode} ${payload.shippingAddress.phoneNumber}`.trim();

    const order: CustomerOrder = {
      orderNumber: payload.orderNumber,
      createdAt: payload.verifiedAt || new Date().toISOString(),
      updatedAt: payload.verifiedAt || new Date().toISOString(),
      status: 'confirmed',
      paymentStatus: 'paid',
      paymentMethod: 'Razorpay Online Payment',
      razorpayOrderId: payload.razorpayOrderId,
      razorpayPaymentId: payload.razorpayPaymentId,
      currency: payload.currency,
      subtotal: payload.subtotal,
      subtotalBeforeOffers: payload.subtotalBeforeOffers,
      offerSavings: payload.offerSavings,
      shippingFee: payload.shippingFee,
      totalAmount: payload.totalAmount,
      itemCount,
      customerName: payload.shippingAddress.fullName,
      customerEmail: payload.shippingAddress.email,
      customerPhone: phone,
      shippingAddress: payload.shippingAddress,
      orderNotes: payload.orderNotes?.trim() || undefined,
      items: orderLines,
      trackingNumber: null,
      courierName: null,
      estimatedDelivery: estimateDeliveryLabel(payload.shippingAddress.countryCode),
      events: buildInitialEvents(payload.verifiedAt || new Date().toISOString()),
    };

    const existingIndex = this.list().findIndex(item => item.orderNumber === order.orderNumber);
    const next =
      existingIndex >= 0
        ? this.list().map((item, idx) => (idx === existingIndex ? order : item))
        : [order, ...this.list()];

    this.commit(next);

    // Best-effort remote sync so orders are also persisted when Supabase migration is live.
    void this.trySyncToSupabase(order);

    return order;
  }

  findByOrderNumber(orderNumber: string): CustomerOrder | null {
    const clean = orderNumber.trim().toUpperCase();
    if (!clean) return null;
    return this.list().find(order => order.orderNumber.toUpperCase() === clean) ?? null;
  }

  /**
   * Checks local storage first; if not found on this device and email is provided,
   * queries the safe Supabase `track_order` RPC (if deployed on the project).
   */
  async lookupOrder(orderNumber: string, email?: string): Promise<CustomerOrder | null> {
    const local = this.findByOrderNumber(orderNumber);
    if (local) return local;

    const cleanNumber = orderNumber.trim().toUpperCase();
    const cleanEmail = email?.trim().toLowerCase();
    if (!cleanNumber || !cleanEmail) return null;

    try {
      const { data, error } = await this.supabase.rpc('track_order', {
        p_order_number: cleanNumber,
        p_email: cleanEmail,
      });
      if (error || !data) return null;
      return this.mapRemoteOrder(data as Record<string, unknown>);
    } catch {
      return null;
    }
  }

  private async trySyncToSupabase(order: CustomerOrder): Promise<void> {
    try {
      const pOrder = {
        order_number: order.orderNumber,
        customer_name: order.customerName,
        customer_email: order.customerEmail,
        customer_phone: order.customerPhone,
        shipping_address: order.shippingAddress,
        currency: order.currency,
        subtotal: order.subtotal,
        discount_total: order.offerSavings,
        shipping_total: order.shippingFee,
        total_amount: order.totalAmount,
        razorpay_order_id: order.razorpayOrderId,
        razorpay_payment_id: order.razorpayPaymentId,
        order_notes: order.orderNotes ?? null,
        estimated_delivery: order.estimatedDelivery,
        initial_event_title: order.events[0]?.title ?? 'Order Submitted & Payment Verified',
        initial_event_description:
          order.events[0]?.description ??
          'Your payment has been confirmed via Razorpay and your order is logged with our Bhadohi studio.',
      };

      const pItems = order.items.map(line => ({
        product_code: line.productCode,
        product_slug: line.slug,
        product_name: line.name,
        image_url: line.imageUrl,
        size: line.size,
        quantity: line.quantity,
        unit_price: line.unitPrice,
        original_unit_price: line.originalUnitPrice ?? null,
        line_total: line.lineTotal,
        offer_name: line.offerName ?? null,
        offer_percent_off: line.offerPercentOff ?? null,
      }));

      const { error } = await this.supabase.rpc('create_order_record', {
        p_order: pOrder,
        p_items: pItems,
      });

      if (error) {
        console.warn('Order saved locally; remote Supabase sync returned:', error.message);
      }
    } catch (err) {
      console.warn('Order saved locally; remote Supabase sync failed:', err);
    }
  }

  private mapRemoteOrder(row: Record<string, unknown>): CustomerOrder | null {
    const orderNumber = String(row['order_number'] ?? '').trim();
    if (!orderNumber) return null;

    const status = (String(row['order_status'] ?? 'confirmed') as OrderStatus) || 'confirmed';
    const createdAt = String(row['created_at'] ?? new Date().toISOString());
    const shippingAddress = (row['shipping_address'] ?? {}) as SavedAddress;
    const rawItems = Array.isArray(row['items']) ? row['items'] : [];
    const items = rawItems.map((entry: Record<string, unknown>) => ({
      productCode: String(entry['product_code'] ?? ''),
      slug: String(entry['product_slug'] ?? ''),
      name: String(entry['product_name'] ?? ''),
      imageUrl: typeof entry['image_url'] === 'string' ? entry['image_url'] : null,
      size: String(entry['size'] ?? 'Standard'),
      quantity: Number(entry['quantity'] ?? 1),
      unitPrice: Number(entry['unit_price'] ?? 0),
      originalUnitPrice:
        entry['original_unit_price'] !== null && entry['original_unit_price'] !== undefined
          ? Number(entry['original_unit_price'])
          : null,
      lineTotal: Number(entry['line_total'] ?? 0),
      currency: String(row['currency'] ?? 'INR'),
      offerName: typeof entry['offer_name'] === 'string' ? entry['offer_name'] : null,
      offerPercentOff:
        entry['offer_percent_off'] !== null && entry['offer_percent_off'] !== undefined
          ? Number(entry['offer_percent_off'])
          : null,
    }));

    const subtotal = Number(row['subtotal'] ?? 0);
    const offerSavings = Number(row['discount_total'] ?? 0);
    const shippingFee = Number(row['shipping_total'] ?? 0);

    return {
      orderNumber,
      createdAt,
      updatedAt: String(row['updated_at'] ?? createdAt),
      status,
      paymentStatus: 'paid',
      paymentMethod: 'Razorpay Online Payment',
      razorpayOrderId: String(row['razorpay_order_id'] ?? ''),
      razorpayPaymentId: String(row['razorpay_payment_id'] ?? ''),
      currency: String(row['currency'] ?? 'INR'),
      subtotal,
      subtotalBeforeOffers: subtotal + offerSavings,
      offerSavings,
      shippingFee,
      totalAmount: Number(row['total_amount'] ?? subtotal + shippingFee),
      itemCount: items.reduce((sum, i) => sum + i.quantity, 0),
      customerName: String(row['customer_name'] ?? ''),
      customerEmail: String(row['customer_email'] ?? ''),
      customerPhone: String(row['customer_phone'] ?? ''),
      shippingAddress,
      orderNotes: typeof row['order_notes'] === 'string' ? row['order_notes'] : undefined,
      items,
      trackingNumber: typeof row['tracking_number'] === 'string' ? row['tracking_number'] : null,
      courierName: typeof row['courier_name'] === 'string' ? row['courier_name'] : null,
      estimatedDelivery: String(
        row['estimated_delivery'] ?? estimateDeliveryLabel(shippingAddress.countryCode ?? 'IN'),
      ),
      events: this.mergeTimelineEvents(
        status,
        createdAt,
        Array.isArray(row['events']) ? (row['events'] as Record<string, unknown>[]) : [],
      ),
    };
  }

  private mergeTimelineEvents(
    currentStatus: OrderStatus,
    createdAt: string,
    remoteEvents: Record<string, unknown>[],
  ): OrderTimelineEvent[] {
    const base = buildInitialEvents(createdAt);
    const byStatus = new Map<string, Record<string, unknown>>();
    for (const ev of remoteEvents) {
      const key = String(ev['status'] ?? '');
      if (key) byStatus.set(key, ev);
    }

    const orderSeq: OrderStatus[] = ['confirmed', 'crafting', 'quality_check', 'shipped', 'delivered'];
    const currentIdx = Math.max(0, orderSeq.indexOf(currentStatus));

    return base.map((step, idx) => {
      const remote = byStatus.get(step.status);
      const completed = idx <= currentIdx || !!remote;
      return {
        ...step,
        title: typeof remote?.['title'] === 'string' && remote['title'] ? remote['title'] : step.title,
        description:
          typeof remote?.['description'] === 'string' && remote['description']
            ? remote['description']
            : step.description,
        timestamp:
          typeof remote?.['created_at'] === 'string' && remote['created_at']
            ? remote['created_at']
            : completed && idx === 0
              ? createdAt
              : '',
        completed,
        current: step.status === currentStatus,
      };
    });
  }

  private commit(next: CustomerOrder[]): void {
    this.list.set(next);
    this.save(next);
  }

  private load(): CustomerOrder[] {
    if (!isPlatformBrowser(this.platformId)) return [];
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(ORDERS_STORAGE_KEY) ?? '[]');
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (order): order is CustomerOrder =>
          !!order &&
          typeof order.orderNumber === 'string' &&
          typeof order.totalAmount === 'number' &&
          Array.isArray(order.items),
      );
    } catch {
      return [];
    }
  }

  private save(orders: CustomerOrder[]): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
    } catch {
      // ignore storage quota errors
    }
  }
}

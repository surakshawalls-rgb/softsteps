import { SavedAddress } from './address.model';
import { CartItem } from './cart.model';
import { PaymentStatus } from './payment.model';

export type OrderStatus =
  | 'confirmed'
  | 'crafting'
  | 'quality_check'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export interface OrderTimelineEvent {
  status: OrderStatus;
  title: string;
  description: string;
  timestamp: string;
  completed: boolean;
  current: boolean;
}

export interface OrderLineItem {
  productCode: string;
  slug: string;
  name: string;
  imageUrl: string | null;
  size: string;
  quantity: number;
  unitPrice: number;
  originalUnitPrice?: number | null;
  lineTotal: number;
  currency: string;
  offerName?: string | null;
  offerPercentOff?: number | null;
}

export interface CustomerOrder {
  orderNumber: string;
  createdAt: string;
  updatedAt: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  currency: string;
  subtotal: number;
  subtotalBeforeOffers: number;
  offerSavings: number;
  shippingFee: number;
  totalAmount: number;
  itemCount: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: SavedAddress;
  orderNotes?: string;
  items: OrderLineItem[];
  trackingNumber?: string | null;
  courierName?: string | null;
  estimatedDelivery: string;
  events: OrderTimelineEvent[];
}

export function cartItemsToOrderLines(items: CartItem[]): OrderLineItem[] {
  return items.map(item => ({
    productCode: item.productCode,
    slug: item.slug,
    name: item.name,
    imageUrl: item.imageUrl,
    size: item.size,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    originalUnitPrice: item.originalUnitPrice ?? null,
    lineTotal: item.unitPrice * item.quantity,
    currency: item.currency,
    offerName: item.offer?.name ?? null,
    offerPercentOff: item.offer?.percentOff ?? null,
  }));
}

export const ORDER_STATUS_META: Record<OrderStatus, { label: string; tone: string }> = {
  confirmed: { label: 'Order Confirmed', tone: 'green' },
  crafting: { label: 'Crafting & Preparing', tone: 'gold' },
  quality_check: { label: 'Quality Inspection', tone: 'gold' },
  shipped: { label: 'Shipped Worldwide', tone: 'blue' },
  delivered: { label: 'Delivered', tone: 'green' },
  cancelled: { label: 'Cancelled', tone: 'red' },
};

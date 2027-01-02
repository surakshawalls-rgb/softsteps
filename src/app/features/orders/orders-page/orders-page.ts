import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { formatMoney } from '../../../core/services/cart.service';
import { OrderService } from '../../../core/services/order.service';
import { CustomerOrder, ORDER_STATUS_META, OrderStatus } from '../../../shared/models/order.model';
import { OrderDetail } from '../order-detail/order-detail';

@Component({
  selector: 'app-orders-page',
  imports: [RouterLink, DatePipe, OrderDetail],
  templateUrl: './orders-page.html',
  styleUrl: './orders-page.css',
})
export class OrdersPage {
  protected readonly orderService = inject(OrderService);
  protected readonly selectedReceipt = signal<CustomerOrder | null>(null);

  money(value: number, currency: string): string {
    return formatMoney(value, currency);
  }

  statusLabel(status: OrderStatus): string {
    return ORDER_STATUS_META[status]?.label ?? 'Order Confirmed';
  }

  statusTone(status: OrderStatus): string {
    return ORDER_STATUS_META[status]?.tone ?? 'green';
  }

  openReceipt(order: CustomerOrder): void {
    this.selectedReceipt.set(order);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  closeReceipt(): void {
    this.selectedReceipt.set(null);
  }
}

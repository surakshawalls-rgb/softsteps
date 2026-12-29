import { DatePipe } from '@angular/common';
import { Component, Input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { formatMoney } from '../../../core/services/cart.service';
import { CustomerOrder, ORDER_STATUS_META } from '../../../shared/models/order.model';

@Component({
  selector: 'app-order-detail',
  imports: [RouterLink, DatePipe],
  templateUrl: './order-detail.html',
  styleUrl: './order-detail.css',
})
export class OrderDetail {
  @Input({ required: true }) order!: CustomerOrder;
  @Input() showSuccessBanner = false;
  @Input() showTrackButton = true;

  protected readonly copied = signal(false);

  money(value: number, currency: string): string {
    return formatMoney(value, currency);
  }

  get statusMeta() {
    return ORDER_STATUS_META[this.order.status] ?? ORDER_STATUS_META.confirmed;
  }

  printReceipt(): void {
    if (typeof window !== 'undefined') {
      window.print();
    }
  }

  async copyOrderId(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.order.orderNumber);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2500);
    } catch {
      // clipboard blocked: silent fallback
    }
  }
}

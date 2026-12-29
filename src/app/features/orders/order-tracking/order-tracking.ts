import { DatePipe } from '@angular/common';
import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription, combineLatest } from 'rxjs';

import { OrderService } from '../../../core/services/order.service';
import { CustomerOrder } from '../../../shared/models/order.model';
import { OrderDetail } from '../order-detail/order-detail';

@Component({
  selector: 'app-order-tracking',
  imports: [RouterLink, FormsModule, DatePipe, OrderDetail],
  templateUrl: './order-tracking.html',
  styleUrl: './order-tracking.css',
})
export class OrderTracking implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  protected readonly orderService = inject(OrderService);
  private sub?: Subscription;

  protected readonly orderIdInput = signal('');
  protected readonly emailInput = signal('');
  protected readonly searching = signal(false);
  protected readonly searched = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly trackedOrder = signal<CustomerOrder | null>(null);

  ngOnInit(): void {
    this.sub = combineLatest([this.route.paramMap, this.route.queryParamMap]).subscribe(
      ([params, query]) => {
        const paramId = params.get('orderId') || query.get('orderId') || '';
        if (paramId) {
          this.orderIdInput.set(paramId);
          void this.searchOrder();
        }
      },
    );
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  selectSavedOrder(orderNumber: string): void {
    this.orderIdInput.set(orderNumber);
    void this.searchOrder();
  }

  async searchOrder(): Promise<void> {
    const cleanId = this.orderIdInput().trim();
    this.errorMessage.set(null);

    if (!cleanId) {
      this.errorMessage.set('Please enter your Order ID (for example, SSC-20261230-A1B2C3).');
      return;
    }

    this.searching.set(true);
    this.searched.set(true);

    try {
      const found = await this.orderService.lookupOrder(cleanId, this.emailInput());
      this.trackedOrder.set(found);
      if (!found) {
        this.errorMessage.set(
          'We could not find an order matching that Order ID. If you placed it on another device, enter the email address used at checkout.',
        );
      }
    } finally {
      this.searching.set(false);
    }
  }
}

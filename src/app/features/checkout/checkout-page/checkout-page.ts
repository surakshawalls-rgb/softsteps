import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { AddressService } from '../../../core/services/address.service';
import { CartService, formatMoney } from '../../../core/services/cart.service';
import { OrderService } from '../../../core/services/order.service';
import { RazorpayService } from '../../../core/services/razorpay.service';
import { AddressInput, SavedAddress } from '../../../shared/models/address.model';
import { CustomerOrder } from '../../../shared/models/order.model';
import { OrderDetail } from '../../orders/order-detail/order-detail';
import { AddressForm } from '../address-form/address-form';

type CheckoutStepState = 'idle' | 'creating_order' | 'awaiting_payment' | 'verifying';

@Component({
  selector: 'app-checkout-page',
  imports: [RouterLink, FormsModule, AddressForm, OrderDetail],
  templateUrl: './checkout-page.html',
  styleUrl: './checkout-page.css',
})
export class CheckoutPage implements OnInit {
  protected readonly cart = inject(CartService);
  protected readonly addressService = inject(AddressService);
  private readonly orderService = inject(OrderService);
  private readonly razorpay = inject(RazorpayService);

  protected readonly selectedAddressId = signal<string | null>(null);
  protected readonly showAddForm = signal(false);
  protected readonly editingAddress = signal<SavedAddress | null>(null);
  protected readonly orderNotes = signal('');

  protected readonly paymentState = signal<CheckoutStepState>('idle');
  protected readonly errorBanner = signal<string | null>(null);
  protected readonly infoBanner = signal<string | null>(null);
  protected readonly confirmedOrder = signal<CustomerOrder | null>(null);

  protected readonly selectedAddress = computed(() => {
    const id = this.selectedAddressId();
    if (!id) return null;
    return this.addressService.addresses().find(addr => addr.id === id) ?? null;
  });

  protected readonly totalSaving = computed(() =>
    this.cart.items().reduce((total, item) => {
      const original = item.originalUnitPrice;
      const unitSave = typeof original === 'number' && original > item.unitPrice ? original - item.unitPrice : 0;
      return total + unitSave * item.quantity;
    }, 0),
  );

  protected readonly subtotalBeforeOffers = computed(
    () => this.cart.subtotal() + this.totalSaving(),
  );

  protected readonly totalAmount = computed(() => this.cart.subtotal());

  protected readonly isBusy = computed(() => this.paymentState() !== 'idle');

  protected readonly buttonLabel = computed(() => {
    switch (this.paymentState()) {
      case 'creating_order':
        return 'Preparing secure payment...';
      case 'awaiting_payment':
        return 'Complete payment in Razorpay...';
      case 'verifying':
        return 'Verifying payment signature...';
      default:
        return `Pay ${this.money(this.totalAmount(), this.cart.currency())} & Place Order`;
    }
  });

  ngOnInit(): void {
    const defaultAddr = this.addressService.defaultAddress();
    if (defaultAddr) {
      this.selectedAddressId.set(defaultAddr.id);
      this.showAddForm.set(false);
    } else {
      this.showAddForm.set(true);
    }
  }

  money(value: number, currency: string): string {
    return formatMoney(value, currency);
  }

  selectAddress(id: string): void {
    this.selectedAddressId.set(id);
    this.errorBanner.set(null);
  }

  openAddAddress(): void {
    this.editingAddress.set(null);
    this.showAddForm.set(true);
    this.errorBanner.set(null);
  }

  openEditAddress(address: SavedAddress, event: Event): void {
    event.stopPropagation();
    this.editingAddress.set(address);
    this.showAddForm.set(true);
  }

  deleteAddress(address: SavedAddress, event: Event): void {
    event.stopPropagation();
    this.addressService.remove(address.id);
    if (this.selectedAddressId() === address.id) {
      const nextDefault = this.addressService.defaultAddress();
      this.selectedAddressId.set(nextDefault?.id ?? null);
    }
    if (!this.addressService.hasAddresses()) {
      this.showAddForm.set(true);
    }
  }

  setDefaultAddress(address: SavedAddress, event: Event): void {
    event.stopPropagation();
    this.addressService.setDefault(address.id);
    this.selectedAddressId.set(address.id);
  }

  onSaveAddress(input: AddressInput): void {
    const editing = this.editingAddress();
    if (editing) {
      const updated = this.addressService.update(editing.id, input);
      if (updated) {
        this.selectedAddressId.set(updated.id);
      }
      this.infoBanner.set('Shipping address updated.');
    } else {
      const created = this.addressService.add(input);
      this.selectedAddressId.set(created.id);
      this.infoBanner.set('Shipping address saved and selected for delivery.');
    }
    this.editingAddress.set(null);
    this.showAddForm.set(false);
    this.errorBanner.set(null);
    setTimeout(() => this.infoBanner.set(null), 3500);
  }

  onCancelAddressForm(): void {
    this.editingAddress.set(null);
    this.showAddForm.set(false);
  }

  async payAndPlaceOrder(): Promise<void> {
    this.errorBanner.set(null);
    this.infoBanner.set(null);

    const address = this.selectedAddress();
    if (!address) {
      this.errorBanner.set('Please add and select a delivery address before proceeding to payment.');
      this.showAddForm.set(true);
      return;
    }

    if (this.cart.items().length === 0) {
      this.errorBanner.set('Your cart is empty. Please add a rug before checking out.');
      return;
    }

    const currency = this.cart.currency() || 'INR';
    const itemsSnapshot = [...this.cart.items()];
    const subtotalSnapshot = this.cart.subtotal();
    const subtotalBeforeOffersSnapshot = this.subtotalBeforeOffers();
    const offerSavingsSnapshot = this.totalSaving();
    const totalSnapshot = this.totalAmount();
    const amountInSmallestUnit = Math.round(totalSnapshot * 100);

    if (!Number.isFinite(amountInSmallestUnit) || amountInSmallestUnit < 100) {
      this.errorBanner.set('Order amount must be at least 1.00 (100 paise) for online payment.');
      return;
    }

    try {
      // 1. Create Razorpay order on backend
      this.paymentState.set('creating_order');
      const orderResp = await this.razorpay.createOrder({
        amount: amountInSmallestUnit,
        currency,
        notes: {
          customer_name: address.fullName,
          customer_email: address.email,
          country: address.countryName,
          item_count: String(this.cart.count()),
        },
      });

      // 2. Open Razorpay Standard Checkout modal
      this.paymentState.set('awaiting_payment');
      const contact = `${address.phoneCountryCode}${address.phoneNumber}`.replace(/\s+/g, '');
      const result = await this.razorpay.openCheckout({
        order: orderResp,
        customerName: address.fullName,
        customerEmail: address.email,
        customerContact: contact,
        description: `Soft Steps Carpets (${itemsSnapshot.length} item${itemsSnapshot.length === 1 ? '' : 's'})`,
        notes: {
          shipping_country: address.countryName,
          city: address.city,
        },
      });

      if (result.status === 'dismissed') {
        this.paymentState.set('idle');
        this.infoBanner.set('Payment window was closed before completing payment. Your cart and address are still saved.');
        return;
      }

      if (result.status === 'failed') {
        this.paymentState.set('idle');
        this.errorBanner.set(`Payment failed: ${result.message}. No money was captured. You can try again.`);
        return;
      }

      // 3. Verify HMAC-SHA256 signature on backend
      this.paymentState.set('verifying');
      const verification = await this.razorpay.verifyPayment({
        razorpay_order_id: result.response.razorpay_order_id,
        razorpay_payment_id: result.response.razorpay_payment_id,
        razorpay_signature: result.response.razorpay_signature,
      });

      // 4. Record confirmed order & clear cart ONLY after backend verification succeeds
      const order = this.orderService.recordConfirmedOrder({
        orderNumber: verification.order_number,
        razorpayOrderId: verification.razorpay_order_id,
        razorpayPaymentId: verification.razorpay_payment_id,
        verifiedAt: verification.verified_at,
        currency,
        subtotal: subtotalSnapshot,
        subtotalBeforeOffers: subtotalBeforeOffersSnapshot,
        offerSavings: offerSavingsSnapshot,
        shippingFee: 0,
        totalAmount: totalSnapshot,
        items: itemsSnapshot,
        shippingAddress: address,
        orderNotes: this.orderNotes(),
      });

      this.cart.clear();
      this.confirmedOrder.set(order);
      this.paymentState.set('idle');

      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (err) {
      this.paymentState.set('idle');
      const message =
        err instanceof Error ? err.message : 'Something went wrong while processing your payment.';
      this.errorBanner.set(message);
    }
  }
}

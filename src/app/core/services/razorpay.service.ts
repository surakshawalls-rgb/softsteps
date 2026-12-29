import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';

import {
  CreateOrderRequest,
  CreateOrderResponse,
  RazorpayFailureResponse,
  RazorpaySuccessResponse,
  VerifyPaymentRequest,
  VerifyPaymentResponse,
} from '../../shared/models/payment.model';

const CHECKOUT_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  notes?: Record<string, string>;
  theme?: {
    color?: string;
  };
  modal?: {
    ondismiss?: () => void;
    escape?: boolean;
    confirm_close?: boolean;
  };
  handler: (response: RazorpaySuccessResponse) => void;
}

interface RazorpayInstance {
  open(): void;
  on(event: 'payment.failed', callback: (response: RazorpayFailureResponse) => void): void;
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

export interface CheckoutModalInput {
  order: CreateOrderResponse;
  customerName: string;
  customerEmail: string;
  customerContact: string;
  description: string;
  notes?: Record<string, string>;
}

export type CheckoutModalResult =
  | { status: 'success'; response: RazorpaySuccessResponse }
  | { status: 'dismissed' }
  | { status: 'failed'; message: string; code?: string };

/**
 * Handles Razorpay Standard Web Checkout cleanly on the frontend:
 * - Never embeds or receives RAZORPAY_KEY_SECRET.
 * - Receives key_id dynamically from POST /api/create-order.
 * - Verifies HMAC-SHA256 signature exclusively on POST /api/verify-payment.
 */
@Injectable({ providedIn: 'root' })
export class RazorpayService {
  private readonly platformId = inject(PLATFORM_ID);
  private scriptPromise: Promise<void> | null = null;

  loadCheckoutScript(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) {
      return Promise.reject(new Error('Razorpay Checkout can only run in a browser.'));
    }
    if (window.Razorpay) {
      return Promise.resolve();
    }
    if (this.scriptPromise) {
      return this.scriptPromise;
    }

    this.scriptPromise = new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(
        `script[src="${CHECKOUT_SCRIPT_URL}"]`,
      );
      if (existing) {
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener(
          'error',
          () => {
            this.scriptPromise = null;
            reject(new Error('Could not load Razorpay Checkout script.'));
          },
          { once: true },
        );
        // If script already finished loading before listener attached:
        if (window.Razorpay) resolve();
        return;
      }

      const script = document.createElement('script');
      script.src = CHECKOUT_SCRIPT_URL;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        this.scriptPromise = null;
        reject(new Error('Could not load Razorpay Checkout. Please check your internet connection.'));
      };
      document.head.appendChild(script);
    });

    return this.scriptPromise;
  }

  async createOrder(payload: CreateOrderRequest): Promise<CreateOrderResponse> {
    const response = await fetch('/api/create-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = (await response.json().catch(() => ({}))) as Partial<CreateOrderResponse> & {
      error?: string;
    };

    if (!response.ok || !data.order_id || !data.key_id) {
      throw new Error(data.error || `Unable to initialize payment (HTTP ${response.status}).`);
    }

    return data as CreateOrderResponse;
  }

  async verifyPayment(payload: VerifyPaymentRequest): Promise<VerifyPaymentResponse> {
    const response = await fetch('/api/verify-payment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = (await response.json().catch(() => ({}))) as Partial<VerifyPaymentResponse> & {
      error?: string;
    };

    if (!response.ok || data.verified !== true || !data.order_number) {
      throw new Error(data.error || 'Payment verification failed. Please contact support.');
    }

    return data as VerifyPaymentResponse;
  }

  async openCheckout(input: CheckoutModalInput): Promise<CheckoutModalResult> {
    await this.loadCheckoutScript();

    if (!window.Razorpay) {
      throw new Error('Razorpay Checkout failed to initialize.');
    }

    const RazorpayCtor = window.Razorpay;

    return new Promise<CheckoutModalResult>(resolve => {
      let settled = false;
      const settle = (result: CheckoutModalResult) => {
        if (settled) return;
        settled = true;
        resolve(result);
      };

      const rzp = new RazorpayCtor({
        key: input.order.key_id,
        amount: input.order.amount,
        currency: input.order.currency,
        name: 'Soft Steps Carpets & Rugs',
        description: input.description,
        order_id: input.order.order_id,
        prefill: {
          name: input.customerName,
          email: input.customerEmail,
          contact: input.customerContact,
        },
        notes: input.notes,
        theme: {
          color: '#29251f',
        },
        modal: {
          escape: true,
          confirm_close: true,
          ondismiss: () => settle({ status: 'dismissed' }),
        },
        handler: (response: RazorpaySuccessResponse) => {
          settle({ status: 'success', response });
        },
      });

      rzp.on('payment.failed', (failure: RazorpayFailureResponse) => {
        const message =
          failure?.error?.description ||
          failure?.error?.reason ||
          'Payment failed. Please try another card or UPI ID.';
        settle({ status: 'failed', message, code: failure?.error?.code });
      });

      rzp.open();
    });
  }
}

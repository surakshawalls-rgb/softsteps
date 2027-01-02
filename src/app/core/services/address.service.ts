import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';

import { AddressInput, SavedAddress } from '../../shared/models/address.model';

const ADDRESS_STORAGE_KEY = 'softsteps.addresses.v1';

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `addr_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Manages international shipping addresses for checkout (Amazon/Flipkart style).
 * Persisted in localStorage so returning buyers immediately see and select saved addresses.
 */
@Injectable({ providedIn: 'root' })
export class AddressService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly list = signal<SavedAddress[]>(this.load());

  readonly addresses = this.list.asReadonly();
  readonly hasAddresses = computed(() => this.list().length > 0);
  readonly defaultAddress = computed(
    () => this.list().find(addr => addr.isDefault) ?? this.list()[0] ?? null,
  );

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      window.addEventListener('storage', event => {
        if (event.key === ADDRESS_STORAGE_KEY) {
          this.list.set(this.load());
        }
      });
    }
  }

  add(input: AddressInput): SavedAddress {
    const now = new Date().toISOString();
    const shouldBeDefault = input.isDefault || this.list().length === 0;
    const newAddress: SavedAddress = {
      ...input,
      id: createId(),
      isDefault: shouldBeDefault,
      createdAt: now,
      updatedAt: now,
    };

    const next = shouldBeDefault
      ? [newAddress, ...this.list().map(addr => ({ ...addr, isDefault: false }))]
      : [...this.list(), newAddress];

    this.commit(next);
    return newAddress;
  }

  update(id: string, input: AddressInput): SavedAddress | null {
    const existing = this.list().find(addr => addr.id === id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const updated: SavedAddress = {
      ...existing,
      ...input,
      id,
      updatedAt: now,
    };

    let next = this.list().map(addr => {
      if (addr.id === id) return updated;
      return input.isDefault ? { ...addr, isDefault: false } : addr;
    });

    if (!next.some(addr => addr.isDefault) && next.length > 0) {
      next = next.map((addr, idx) => ({ ...addr, isDefault: idx === 0 }));
    }

    this.commit(next);
    return updated;
  }

  setDefault(id: string): void {
    const next = this.list().map(addr => ({ ...addr, isDefault: addr.id === id }));
    this.commit(next);
  }

  remove(id: string): void {
    let next = this.list().filter(addr => addr.id !== id);
    if (!next.some(addr => addr.isDefault) && next.length > 0) {
      next = next.map((addr, idx) => ({ ...addr, isDefault: idx === 0 }));
    }
    this.commit(next);
  }

  getById(id: string): SavedAddress | null {
    return this.list().find(addr => addr.id === id) ?? null;
  }

  private commit(next: SavedAddress[]): void {
    this.list.set(next);
    this.save(next);
  }

  private load(): SavedAddress[] {
    if (!isPlatformBrowser(this.platformId)) return [];
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(ADDRESS_STORAGE_KEY) ?? '[]');
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (entry): entry is SavedAddress =>
          !!entry &&
          typeof entry.id === 'string' &&
          typeof entry.fullName === 'string' &&
          typeof entry.addressLine1 === 'string' &&
          typeof entry.countryCode === 'string',
      );
    } catch {
      return [];
    }
  }

  private save(addresses: SavedAddress[]): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      localStorage.setItem(ADDRESS_STORAGE_KEY, JSON.stringify(addresses));
    } catch {
      // ignore storage quota errors
    }
  }
}

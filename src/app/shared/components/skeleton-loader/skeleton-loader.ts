import { Component, Input } from '@angular/core';

export type SkeletonVariant = 'product-grid' | 'product-rail' | 'product-detail' | 'order-list' | 'kpi-grid';

@Component({
  selector: 'app-skeleton-loader',
  standalone: true,
  template: `
    @switch (variant) {
      @case ('product-rail') {
        <div class="mx-auto max-w-7xl px-5 py-16 lg:px-8" aria-busy="true" aria-label="Loading popular carpets">
          <div class="mb-8 flex items-end justify-between gap-4">
            <div class="space-y-3">
              <div class="ss-skeleton h-3 w-28 rounded-full"></div>
              <div class="ss-skeleton h-9 w-64 rounded-lg"></div>
            </div>
            <div class="ss-skeleton hidden h-4 w-32 rounded-full sm:block"></div>
          </div>
          <div class="flex gap-6 overflow-hidden">
            @for (item of items(6); track item) {
              <div class="w-44 shrink-0 space-y-3 sm:w-52">
                <div class="ss-skeleton h-64 w-full rounded-2xl"></div>
                <div class="ss-skeleton mx-auto h-3 w-24 rounded-full"></div>
                <div class="ss-skeleton mx-auto h-4 w-36 rounded-full"></div>
              </div>
            }
          </div>
        </div>
      }

      @case ('product-grid') {
        <div class="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-busy="true" aria-label="Loading rugs">
          @for (item of items(count); track item) {
            <div class="overflow-hidden rounded-2xl border border-[#e8e1d8] bg-[#fffdf9] p-3">
              <div class="ss-skeleton aspect-[4/5] w-full rounded-xl"></div>
              <div class="mt-4 space-y-2.5 px-1 pb-2">
                <div class="ss-skeleton h-2.5 w-20 rounded-full"></div>
                <div class="ss-skeleton h-5 w-4/5 rounded-md"></div>
                <div class="flex items-center justify-between pt-1">
                  <div class="ss-skeleton h-4 w-20 rounded-md"></div>
                  <div class="ss-skeleton h-3 w-12 rounded-full"></div>
                </div>
              </div>
            </div>
          }
        </div>
      }

      @case ('product-detail') {
        <div class="grid gap-10 lg:grid-cols-2" aria-busy="true" aria-label="Loading product details">
          <div class="space-y-4">
            <div class="ss-skeleton aspect-[4/5] w-full rounded-2xl"></div>
            <div class="flex gap-3">
              @for (item of items(4); track item) {
                <div class="ss-skeleton h-20 w-20 rounded-xl"></div>
              }
            </div>
          </div>
          <div class="space-y-5 pt-4">
            <div class="ss-skeleton h-3 w-28 rounded-full"></div>
            <div class="ss-skeleton h-12 w-5/6 rounded-xl"></div>
            <div class="ss-skeleton h-7 w-36 rounded-lg"></div>
            <div class="space-y-2.5 pt-2">
              <div class="ss-skeleton h-4 w-full rounded-full"></div>
              <div class="ss-skeleton h-4 w-11/12 rounded-full"></div>
              <div class="ss-skeleton h-4 w-3/4 rounded-full"></div>
            </div>
            <div class="flex gap-3 pt-4">
              <div class="ss-skeleton h-10 w-24 rounded-full"></div>
              <div class="ss-skeleton h-10 w-24 rounded-full"></div>
              <div class="ss-skeleton h-10 w-24 rounded-full"></div>
            </div>
            <div class="ss-skeleton mt-4 h-14 w-full rounded-full"></div>
            <div class="ss-skeleton h-12 w-full rounded-full"></div>
          </div>
        </div>
      }

      @case ('order-list') {
        <div class="grid gap-4" aria-busy="true" aria-label="Loading orders">
          @for (item of items(count); track item) {
            <div class="rounded-2xl border border-[#e6dfd3] bg-white p-5">
              <div class="flex flex-wrap items-center justify-between gap-4">
                <div class="flex flex-wrap gap-6">
                  <div class="space-y-2">
                    <div class="ss-skeleton h-2.5 w-16 rounded-full"></div>
                    <div class="ss-skeleton h-4 w-36 rounded-md"></div>
                  </div>
                  <div class="space-y-2">
                    <div class="ss-skeleton h-2.5 w-16 rounded-full"></div>
                    <div class="ss-skeleton h-4 w-28 rounded-md"></div>
                  </div>
                  <div class="space-y-2">
                    <div class="ss-skeleton h-2.5 w-12 rounded-full"></div>
                    <div class="ss-skeleton h-4 w-20 rounded-md"></div>
                  </div>
                </div>
                <div class="ss-skeleton h-7 w-28 rounded-full"></div>
              </div>
            </div>
          }
        </div>
      }

      @case ('kpi-grid') {
        <div class="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true" aria-label="Loading metrics">
          @for (item of items(4); track item) {
            <div class="rounded-2xl border border-[#e8e1d8] bg-white p-5 space-y-3">
              <div class="ss-skeleton h-3 w-24 rounded-full"></div>
              <div class="ss-skeleton h-9 w-20 rounded-lg"></div>
              <div class="ss-skeleton h-2.5 w-32 rounded-full"></div>
            </div>
          }
        </div>
      }
    }
  `,
})
export class SkeletonLoader {
  @Input() variant: SkeletonVariant = 'product-grid';
  @Input() count = 8;

  items(n: number): number[] {
    return Array.from({ length: Math.max(1, n) }, (_, i) => i);
  }
}

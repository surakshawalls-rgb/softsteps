import { Component, inject } from '@angular/core';
import { NetworkStatusService } from '../../../core/services/network-status.service';

@Component({
  selector: 'app-network-banner',
  standalone: true,
  template: `
    @if (!network.isOnline()) {
      <div
        class="fixed bottom-4 left-1/2 z-[120] -translate-x-1/2 flex items-center gap-2.5 rounded-full border border-amber-500/40 bg-[#211f1a]/95 px-5 py-2.5 text-xs font-semibold text-[#f6efe3] shadow-xl backdrop-blur-md no-print"
        role="status"
        aria-live="assertive"
      >
        <span class="h-2 w-2 rounded-full bg-amber-400 animate-pulse" aria-hidden="true"></span>
        <span>You’re offline · Showing cached catalog</span>
      </div>
    } @else if (network.justReconnected()) {
      <div
        class="fixed bottom-4 left-1/2 z-[120] -translate-x-1/2 flex items-center gap-2.5 rounded-full border border-emerald-500/30 bg-[#1e3a27]/95 px-5 py-2.5 text-xs font-semibold text-emerald-50 shadow-xl backdrop-blur-md no-print"
        role="status"
        aria-live="polite"
      >
        <span class="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true"></span>
        <span>Back online · Connected</span>
      </div>
    }
  `,
})
export class NetworkBanner {
  protected readonly network = inject(NetworkStatusService);
}

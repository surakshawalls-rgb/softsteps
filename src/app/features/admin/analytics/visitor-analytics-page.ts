import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { SupabaseService } from '../../../core/services/supabase.service';

interface VisitorEvent {
  id: string;
  page_path: string;
  referrer_host: string | null;
  device_type: string;
  browser_name: string;
  created_at: string;
}

interface VisitorStats {
  total_page_views: number;
  unique_visitors: number;
  page_views_today: number;
  visitors_today: number;
}

@Component({
  selector: 'app-visitor-analytics-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './visitor-analytics-page.html',
  styleUrl: './visitor-analytics-page.css',
})
export class VisitorAnalyticsPage implements OnInit {
  private readonly supabase = inject(SupabaseService);
  private readonly cdr = inject(ChangeDetectorRef);

  loading = true;
  error = '';
  events: VisitorEvent[] = [];
  stats: VisitorStats = {
    total_page_views: 0,
    unique_visitors: 0,
    page_views_today: 0,
    visitors_today: 0,
  };

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading = true;
    this.error = '';

    try {
      const [statsResult, eventsResult] = await Promise.all([
        this.supabase.client.rpc('ss_site_visitor_stats'),
        this.supabase.client
          .from('site_visitor_events')
          .select('id, page_path, referrer_host, device_type, browser_name, created_at')
          .order('created_at', { ascending: false })
          .limit(50),
      ]);

      if (statsResult.error) throw statsResult.error;
      if (eventsResult.error) throw eventsResult.error;

      const row = Array.isArray(statsResult.data) ? statsResult.data[0] : statsResult.data;
      if (row) {
        this.stats = {
          total_page_views: Number(row['total_page_views'] ?? 0),
          unique_visitors: Number(row['unique_visitors'] ?? 0),
          page_views_today: Number(row['page_views_today'] ?? 0),
          visitors_today: Number(row['visitors_today'] ?? 0),
        };
      }
      this.events = (eventsResult.data ?? []) as VisitorEvent[];
    } catch (error: unknown) {
      console.error('Unable to load visitor analytics:', error);
      this.error = 'Visitor analytics is not available. Check the analytics setup and try again.';
      this.events = [];
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  formatDate(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';

    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  }
}

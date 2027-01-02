import { ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Notification as NotificationService } from '../../../core/services/notification';
import { SupabaseService } from '../../../core/services/supabase.service';

interface CustomRequirementSubmission {
  id: string;
  reference_number: number;
  name: string;
  email: string | null;
  phone: string;
  requirement_type: string;
  project_size: string | null;
  material: string | null;
  reference_image_paths: string[] | null;
  status: string;
  created_at: string;
}

@Component({
  selector: 'app-requirements-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './requirements-page.html',
  styleUrl: './requirements-page.css',
})
export class RequirementsPage implements OnInit {
  private readonly supabase = inject(SupabaseService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  submissions: CustomRequirementSubmission[] = [];
  loading = true;
  error = '';

  ngOnInit(): void {
    void this.load();
    this.notifications.adminInsert$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((item) => {
        if (item.type === 'custom_requirement') void this.load(true);
      });
  }

  async load(silent = false): Promise<void> {
    if (!silent) this.loading = true;
    this.error = '';

    try {
      const { data, error } = await this.supabase.client
        .from('custom_requirement_submissions')
        .select(
          'id, reference_number, name, email, phone, requirement_type, project_size, material, reference_image_paths, status, created_at'
        )
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) throw error;
      this.submissions = (data ?? []) as CustomRequirementSubmission[];
    } catch (error: unknown) {
      console.error('Unable to load custom requirement submissions:', error);
      this.error = 'Unable to load enquiries. Check administrator access and try again.';
      this.submissions = [];
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  reference(item: CustomRequirementSubmission): string {
    return item.reference_number ? `#${item.reference_number}` : `#${item.id.slice(0, 8)}`;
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

  formatValue(value: string): string {
    return value.replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  }
}

import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SupabaseService } from '../../../core/services/supabase.service';

interface RequirementDetail {
  id: string;
  reference_number: number;
  name: string;
  email: string | null;
  phone: string;
  requirement_type: string;
  project_size: string | null;
  preferred_size: string | null;
  material: string | null;
  colour: string | null;
  budget: string | null;
  location: string | null;
  details: string;
  reference_image_paths: string[] | null;
  status: string;
  created_at: string;
}

interface ReferenceImage {
  fileName: string;
  previewUrl: string;
  error: string;
}

@Component({
  selector: 'app-requirement-detail-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './requirement-detail-page.html',
  styleUrl: './requirement-detail-page.css',
})
export class RequirementDetailPage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly supabase = inject(SupabaseService);
  private readonly cdr = inject(ChangeDetectorRef);

  submission: RequirementDetail | null = null;
  images: ReferenceImage[] = [];
  loading = true;
  error = '';

  ngOnInit(): void {
    void this.load();
  }

  ngOnDestroy(): void {
    this.revokeImageUrls();
  }

  async load(): Promise<void> {
    this.loading = true;
    this.error = '';
    this.revokeImageUrls();
    this.images = [];

    try {
      const id = this.route.snapshot.paramMap.get('id');
      if (!id) throw new Error('The enquiry reference is missing.');

      const { data, error } = await this.supabase.client
        .from('custom_requirement_submissions')
        .select(
          'id, reference_number, name, email, phone, requirement_type, project_size, preferred_size, material, colour, budget, location, details, reference_image_paths, status, created_at'
        )
        .eq('id', id)
        .maybeSingle();

      if (error) throw error;
      if (!data) throw new Error('This enquiry could not be found.');

      this.submission = data as RequirementDetail;
      await this.loadImages(this.submission.reference_image_paths ?? []);
    } catch (error: unknown) {
      console.error('Unable to load custom requirement detail:', error);
      this.error = error instanceof Error
        ? error.message
        : 'Unable to load this enquiry. Please try again.';
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  referenceNumber(): string {
    if (!this.submission) return '';
    return this.submission.reference_number
      ? `#${this.submission.reference_number}`
      : `#${this.submission.id.slice(0, 8)}`;
  }

  formatValue(value: string | null): string {
    return value
      ? value.replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
      : 'Not provided';
  }

  formatDate(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';

    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  }

  private async loadImages(paths: string[]): Promise<void> {
    const storage = this.supabase.client.storage.from('custom-requirement-images');
    const validPath = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png)$/;

    this.images = await Promise.all(paths.map(async (path): Promise<ReferenceImage> => {
      const fileName = path.split('/').pop() ?? 'reference-image';
      if (!validPath.test(path)) {
        return { fileName, previewUrl: '', error: 'This image reference is invalid.' };
      }

      try {
        const { data, error } = await storage.download(path);
        if (error) throw error;

        return {
          fileName,
          previewUrl: URL.createObjectURL(data),
          error: '',
        };
      } catch (error: unknown) {
        console.error(`Unable to download reference image ${fileName}:`, error);
        return {
          fileName,
          previewUrl: '',
          error: 'Could not load this image. Check storage access and try again.',
        };
      }
    }));
  }

  private revokeImageUrls(): void {
    this.images.forEach(image => {
      if (image.previewUrl) URL.revokeObjectURL(image.previewUrl);
    });
  }
}

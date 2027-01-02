import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';

import { SupabaseService } from '../../../core/services/supabase.service';

@Component({
  selector: 'app-enquiry-form',
  imports: [FormsModule, RouterLink],
  templateUrl: './enquiry-form.html',
  styleUrl: './enquiry-form.css',
})
export class EnquiryForm implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly supabaseService = inject(SupabaseService);
  private sub?: Subscription;

  isSubmitting = false;
  submitted = false;
  submissionRef = '';
  errorMessage = '';
  whatsappUrl = '';

  selectedProduct: { name: string; code: string; slug: string } | null = null;

  form = {
    name: '',
    email: '',
    phone: '',
    projectType: '',
    location: '',
    details: '',
  };

  ngOnInit(): void {
    this.sub = this.route.queryParamMap.subscribe(params => {
      const product = params.get('product')?.trim() ?? '';
      const code = params.get('code')?.trim() ?? '';
      const slug = params.get('slug')?.trim() ?? '';

      if (product) {
        this.selectedProduct = { name: product, code, slug };
        if (!this.form.projectType) {
          this.form.projectType = 'Product enquiry';
        }
        if (!this.form.details.trim()) {
          const ref = code ? ` (Code: ${code})` : '';
          this.form.details = `I would like to enquire about "${product}"${ref}. Please share pricing, available sizes, custom options, and delivery timeline.`;
        }
      }
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  clearSelectedProduct(): void {
    this.selectedProduct = null;
  }

  async submitEnquiry(): Promise<void> {
    if (this.isSubmitting || this.submitted) return;

    const name = this.form.name.trim();
    const email = this.form.email.trim();
    const phone = this.form.phone.trim();
    const projectType = this.form.projectType.trim() || (this.selectedProduct ? 'Product enquiry' : 'Project enquiry');
    const location = this.form.location.trim();
    const details = this.form.details.trim();

    if (!name || !email || !phone || !details) {
      this.errorMessage = 'Please complete the required fields: name, email, phone, and requirement details.';
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.errorMessage = 'Please enter a valid email address.';
      return;
    }

    const enrichedDetails = this.selectedProduct
      ? `[Product: ${this.selectedProduct.name}${this.selectedProduct.code ? ` | Code: ${this.selectedProduct.code}` : ''}]\n\n${details}`
      : details;

    this.isSubmitting = true;
    this.errorMessage = '';
    const submissionId = crypto.randomUUID();

    try {
      const { error } = await this.supabaseService.client
        .from('custom_requirement_submissions')
        .insert({
          id: submissionId,
          name,
          email,
          phone,
          requirement_type: projectType,
          project_size: null,
          material: null,
          location: location || null,
          details: enrichedDetails,
          reference_image_paths: [],
          status: 'new',
        });

      if (error) {
        console.error('Enquiry insert failed:', error);
        throw new Error(
          error.code === '42P01' || error.code === 'PGRST205'
            ? 'The enquiry service is temporarily unavailable. Please try again later or email us directly.'
            : 'We could not save your enquiry right now. Please try again.',
        );
      }

      // Trigger admin email notification (best-effort; never blocks confirmation).
      try {
        await this.supabaseService.client.functions.invoke('notify-custom-requirement', {
          body: { submissionId },
        });
      } catch (notifyErr) {
        console.warn('Enquiry saved, but admin email notification could not be reached:', notifyErr);
      }

      const whatsappMessage = [
        'Enquiry — Soft Steps Carpets & Rugs',
        `Reference: ${submissionId.slice(0, 8).toUpperCase()}`,
        ...(this.selectedProduct
          ? [`Product: ${this.selectedProduct.name}${this.selectedProduct.code ? ` (${this.selectedProduct.code})` : ''}`]
          : []),
        `Name: ${name}`,
        `Email: ${email}`,
        `Phone: ${phone}`,
        `Project type: ${projectType}`,
        `Location: ${location || 'Not specified'}`,
        `Requirement: ${details}`,
      ].join('\n');

      this.whatsappUrl = `https://wa.me/917007131072?text=${encodeURIComponent(whatsappMessage)}`;
      this.submissionRef = submissionId.slice(0, 8).toUpperCase();
      this.submitted = true;
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : 'Something went wrong. Please try again.';
    } finally {
      this.isSubmitting = false;
    }
  }

  resetForm(): void {
    this.submitted = false;
    this.submissionRef = '';
    this.whatsappUrl = '';
    this.errorMessage = '';
    this.form = {
      name: '',
      email: '',
      phone: '',
      projectType: this.selectedProduct ? 'Product enquiry' : '',
      location: '',
      details: '',
    };
  }
}

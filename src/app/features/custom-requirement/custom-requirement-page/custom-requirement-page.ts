import { Component, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SupabaseService } from '../../../core/services/supabase.service';

interface ReferenceImage {
  file: File;
  previewUrl: string;
}

@Component({
  selector: 'app-custom-requirement-page',
  imports: [FormsModule],
  templateUrl: './custom-requirement-page.html',
  styleUrl: './custom-requirement-page.css'
})
export class CustomRequirementPage implements OnDestroy {
  constructor(private readonly supabaseService: SupabaseService) {}

  readonly maxImages = 3;
  readonly maxImageSize = 5 * 1024 * 1024;
  submitted = false;
  isSubmitting = false;
  errorMessage = '';
  imageError = '';
  referenceImages: ReferenceImage[] = [];

  form = {
    name: '',
    email: '',
    phone: '',
    requirementType: '',
    projectSize: '',
    material: '',
    location: '',
    details: ''
  };

  ngOnDestroy(): void {
    this.referenceImages.forEach(image => URL.revokeObjectURL(image.previewUrl));
  }

  async onImagesSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const selectedFiles = Array.from(input.files ?? []);
    input.value = '';
    this.imageError = '';

    for (const file of selectedFiles) {
      if (this.referenceImages.some(image =>
        image.file.name === file.name && image.file.size === file.size
      )) {
        continue;
      }

      const extension = file.name.split('.').pop()?.toLowerCase();
      const validType =
        (extension === 'jpg' || extension === 'jpeg') && file.type === 'image/jpeg' ||
        extension === 'png' && file.type === 'image/png';

      if (file.size === 0 || file.size > this.maxImageSize) {
        this.imageError = `${file.name}: image must be 5 MB or smaller.`;
        continue;
      }

      let validSignature = false;
      try {
        validSignature = await this.hasValidImageSignature(file);
      } catch (error) {
        console.error('Could not validate custom requirement image:', error);
      }

      if (!validType || !validSignature) {
        this.imageError = `${file.name}: choose a valid JPG, JPEG or PNG image.`;
        continue;
      }

      if (this.referenceImages.length >= this.maxImages) {
        this.imageError = `You can add up to ${this.maxImages} images.`;
        break;
      }

      this.referenceImages = [
        ...this.referenceImages,
        { file, previewUrl: URL.createObjectURL(file) }
      ];
    }
  }

  removeImage(index: number): void {
    const image = this.referenceImages[index];
    if (image) {
      URL.revokeObjectURL(image.previewUrl);
      this.referenceImages = this.referenceImages.filter((_, imageIndex) => imageIndex !== index);
    }
    this.imageError = '';
  }

  async submit(): Promise<void> {
    if (this.isSubmitting || this.submitted) return;

    const name = this.form.name.trim();
    const phone = this.form.phone.trim();
    const details = this.form.details.trim();
    const requirementType = this.form.requirementType.trim();
    const email = this.form.email.trim();

    if (!name || !phone || !details || !requirementType) {
      this.errorMessage = 'Please complete the required fields: name, phone, project type and project details.';
      return;
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.errorMessage = 'Enter a valid email address, or leave the email field blank.';
      return;
    }

    this.isSubmitting = true;
    this.errorMessage = '';
    const submissionId = crypto.randomUUID();
    const storage = this.supabaseService.client.storage.from('custom-requirement-images');

    try {
      const imagePaths: string[] = [];
      for (const image of this.referenceImages) {
        const extension = image.file.name.split('.').pop()?.toLowerCase() === 'png' ? 'png' : 'jpg';
        const path = `${submissionId}/${crypto.randomUUID()}.${extension}`;
        const { error } = await storage.upload(path, image.file, {
          contentType: image.file.type,
          cacheControl: '3600',
          upsert: false
        });

        if (error) {
          console.error('Custom requirement image upload failed:', error);
          throw new Error('We could not upload your reference images. Please try again or remove the images and submit your enquiry.');
        }

        imagePaths.push(path);
      }

      const { error } = await this.supabaseService.client
        .from('custom_requirement_submissions')
        .insert({
          id: submissionId,
          name,
          email: email || null,
          phone,
          requirement_type: requirementType,
          project_size: this.form.projectSize.trim() || null,
          material: this.form.material || null,
          location: this.form.location.trim() || null,
          details,
          reference_image_paths: imagePaths,
          status: 'new'
        });

      if (error) {
        console.error('Custom requirement insert failed:', error);
        throw new Error(
          error.code === '42P01' || error.code === 'PGRST205'
            ? 'The enquiry table is not available yet. Please contact us directly.'
            : error.code === '42501'
              ? 'Submission permissions are not configured correctly. Please contact us directly.'
              : 'We could not save your requirement. Please try again or contact us directly.'
        );
      }
      try {
        const { error: notificationError } =
          await this.supabaseService.client.functions.invoke(
            'notify-custom-requirement',
            { body: { submissionId } }
          );

        if (notificationError) {
          console.warn(
            'Enquiry saved, but admin email notification failed:',
            notificationError
          );
        }
      } catch (notificationError) {
        console.warn(
          'Enquiry saved, but admin email notification could not be reached:',
          notificationError
        );
      }

      this.submitted = true;
      this.referenceImages.forEach(image => URL.revokeObjectURL(image.previewUrl));
      this.referenceImages = [];
    } catch (error) {
      console.error('Custom requirement submission failed:', error);
      this.errorMessage = error instanceof Error
        ? error.message
        : 'Something went wrong. Please try again.';
    } finally {
      this.isSubmitting = false;
    }
  }

  private async hasValidImageSignature(file: File): Promise<boolean> {
    const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    const extension = file.name.split('.').pop()?.toLowerCase();

    if (extension === 'png') {
      return bytes.length === 8 &&
        bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
        bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
    }

    return extension === 'jpg' || extension === 'jpeg'
      ? bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
      : false;
  }
}

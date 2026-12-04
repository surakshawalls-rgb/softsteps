import { TestBed } from '@angular/core/testing';
import { SupabaseService } from '../../../core/services/supabase.service';
import { CustomRequirementPage } from './custom-requirement-page';

describe('CustomRequirementPage image validation', () => {
  let page: CustomRequirementPage;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        CustomRequirementPage,
        { provide: SupabaseService, useValue: {} }
      ]
    });
    page = TestBed.inject(CustomRequirementPage);
  });

  it('rejects unsupported image extensions', async () => {
    const input = {
      files: [new File(['gif data'], 'reference.gif', { type: 'image/gif' })],
      value: 'selected'
    };

    await page.onImagesSelected({ target: input } as unknown as Event);

    expect(page.referenceImages).toHaveLength(0);
    expect(page.imageError).toContain('JPG, JPEG or PNG');
    expect(input.value).toBe('');
  });

  it('rejects a JPEG with an invalid file signature', async () => {
    const input = {
      files: [new File(['not a jpeg'], 'reference.jpg', { type: 'image/jpeg' })],
      value: 'selected'
    };

    await page.onImagesSelected({ target: input } as unknown as Event);

    expect(page.referenceImages).toHaveLength(0);
    expect(page.imageError).toContain('valid JPG, JPEG or PNG');
  });
});

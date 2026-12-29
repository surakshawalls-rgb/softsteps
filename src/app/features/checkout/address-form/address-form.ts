import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { AddressInput, AddressType, SavedAddress } from '../../../shared/models/address.model';
import { INTERNATIONAL_COUNTRIES, findCountry } from '../../../shared/utils/countries';

@Component({
  selector: 'app-address-form',
  imports: [ReactiveFormsModule],
  templateUrl: './address-form.html',
  styleUrl: './address-form.css',
})
export class AddressForm implements OnChanges {
  private readonly fb = inject(FormBuilder);

  @Input() initialAddress: SavedAddress | null = null;
  @Input() submitLabel = 'Save & deliver here';
  @Input() showCancel = false;

  @Output() saveAddress = new EventEmitter<AddressInput>();
  @Output() cancel = new EventEmitter<void>();

  protected readonly countries = INTERNATIONAL_COUNTRIES;
  protected readonly addressTypes: { value: AddressType; label: string }[] = [
    { value: 'home', label: 'Home' },
    { value: 'office', label: 'Office' },
    { value: 'studio', label: 'Design Studio' },
    { value: 'hospitality', label: 'Hotel / Project' },
  ];

  protected readonly form = this.fb.nonNullable.group({
    label: ['', [Validators.maxLength(40)]],
    addressType: ['home' as AddressType],
    fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
    countryCode: ['IN', [Validators.required]],
    phoneCountryCode: ['+91', [Validators.required, Validators.maxLength(8)]],
    phoneNumber: ['', [Validators.required, Validators.pattern(/^[0-9\s\-()]{6,20}$/)]],
    companyName: ['', [Validators.maxLength(100)]],
    taxId: ['', [Validators.maxLength(50)]],
    addressLine1: ['', [Validators.required, Validators.minLength(4), Validators.maxLength(180)]],
    addressLine2: ['', [Validators.maxLength(180)]],
    city: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    stateOrProvince: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    postalCode: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(20)]],
    deliveryInstructions: ['', [Validators.maxLength(300)]],
    isDefault: [true],
  });

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['initialAddress']) {
      if (this.initialAddress) {
        const a = this.initialAddress;
        this.form.patchValue({
          label: a.label,
          addressType: a.addressType,
          fullName: a.fullName,
          email: a.email,
          countryCode: a.countryCode,
          phoneCountryCode: a.phoneCountryCode,
          phoneNumber: a.phoneNumber,
          companyName: a.companyName ?? '',
          taxId: a.taxId ?? '',
          addressLine1: a.addressLine1,
          addressLine2: a.addressLine2 ?? '',
          city: a.city,
          stateOrProvince: a.stateOrProvince,
          postalCode: a.postalCode,
          deliveryInstructions: a.deliveryInstructions ?? '',
          isDefault: a.isDefault,
        });
      } else {
        this.form.reset({
          label: '',
          addressType: 'home',
          fullName: '',
          email: '',
          countryCode: 'IN',
          phoneCountryCode: '+91',
          phoneNumber: '',
          companyName: '',
          taxId: '',
          addressLine1: '',
          addressLine2: '',
          city: '',
          stateOrProvince: '',
          postalCode: '',
          deliveryInstructions: '',
          isDefault: true,
        });
      }
    }
  }

  get selectedCountry() {
    return findCountry(this.form.controls.countryCode.value);
  }

  onCountryChange(): void {
    const country = findCountry(this.form.controls.countryCode.value);
    this.form.controls.phoneCountryCode.setValue(country.dialCode);
  }

  selectType(type: AddressType): void {
    this.form.controls.addressType.setValue(type);
  }

  hasError(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || control.dirty);
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    const country = findCountry(raw.countryCode);
    const typeLabel =
      this.addressTypes.find(t => t.value === raw.addressType)?.label ?? 'Shipping Address';

    this.saveAddress.emit({
      label: raw.label.trim() || typeLabel,
      addressType: raw.addressType,
      fullName: raw.fullName.trim(),
      email: raw.email.trim(),
      phoneCountryCode: raw.phoneCountryCode.trim(),
      phoneNumber: raw.phoneNumber.trim(),
      companyName: raw.companyName.trim() || undefined,
      taxId: raw.taxId.trim() || undefined,
      addressLine1: raw.addressLine1.trim(),
      addressLine2: raw.addressLine2.trim() || undefined,
      city: raw.city.trim(),
      stateOrProvince: raw.stateOrProvince.trim(),
      postalCode: raw.postalCode.trim(),
      countryCode: country.code,
      countryName: country.name,
      deliveryInstructions: raw.deliveryInstructions.trim() || undefined,
      isDefault: raw.isDefault,
    });
  }
}

export type AddressType = 'home' | 'office' | 'studio' | 'hospitality';

export interface SavedAddress {
  id: string;
  label: string;
  addressType: AddressType;
  fullName: string;
  email: string;
  phoneCountryCode: string;
  phoneNumber: string;
  companyName?: string;
  taxId?: string; // GST / VAT / EORI for international buyers
  addressLine1: string;
  addressLine2?: string;
  city: string;
  stateOrProvince: string;
  postalCode: string;
  countryCode: string;
  countryName: string;
  deliveryInstructions?: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export type AddressInput = Omit<SavedAddress, 'id' | 'createdAt' | 'updatedAt'>;

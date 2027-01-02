export interface CountryOption {
  code: string;
  name: string;
  dialCode: string;
  postalLabel: string;
  regionLabel: string;
}

/** Major international markets served by Soft Steps Carpets & Rugs. */
export const INTERNATIONAL_COUNTRIES: CountryOption[] = [
  { code: 'IN', name: 'India', dialCode: '+91', postalLabel: 'PIN Code', regionLabel: 'State' },
  { code: 'US', name: 'United States', dialCode: '+1', postalLabel: 'ZIP Code', regionLabel: 'State' },
  { code: 'GB', name: 'United Kingdom', dialCode: '+44', postalLabel: 'Postcode', regionLabel: 'County / Region' },
  { code: 'AE', name: 'United Arab Emirates', dialCode: '+971', postalLabel: 'PO Box / Postal Code', regionLabel: 'Emirate' },
  { code: 'CA', name: 'Canada', dialCode: '+1', postalLabel: 'Postal Code', regionLabel: 'Province' },
  { code: 'AU', name: 'Australia', dialCode: '+61', postalLabel: 'Postcode', regionLabel: 'State / Territory' },
  { code: 'DE', name: 'Germany', dialCode: '+49', postalLabel: 'PLZ / Postal Code', regionLabel: 'State (Bundesland)' },
  { code: 'FR', name: 'France', dialCode: '+33', postalLabel: 'Postal Code', regionLabel: 'Region' },
  { code: 'IT', name: 'Italy', dialCode: '+39', postalLabel: 'CAP / Postal Code', regionLabel: 'Province / Region' },
  { code: 'ES', name: 'Spain', dialCode: '+34', postalLabel: 'Postal Code', regionLabel: 'Province' },
  { code: 'NL', name: 'Netherlands', dialCode: '+31', postalLabel: 'Postal Code', regionLabel: 'Province' },
  { code: 'BE', name: 'Belgium', dialCode: '+32', postalLabel: 'Postal Code', regionLabel: 'Province / Region' },
  { code: 'CH', name: 'Switzerland', dialCode: '+41', postalLabel: 'Postal Code', regionLabel: 'Canton' },
  { code: 'SE', name: 'Sweden', dialCode: '+46', postalLabel: 'Postal Code', regionLabel: 'County' },
  { code: 'NO', name: 'Norway', dialCode: '+47', postalLabel: 'Postal Code', regionLabel: 'County' },
  { code: 'DK', name: 'Denmark', dialCode: '+45', postalLabel: 'Postal Code', regionLabel: 'Region' },
  { code: 'SG', name: 'Singapore', dialCode: '+65', postalLabel: 'Postal Code', regionLabel: 'District / Region' },
  { code: 'JP', name: 'Japan', dialCode: '+81', postalLabel: 'Postal Code', regionLabel: 'Prefecture' },
  { code: 'KR', name: 'South Korea', dialCode: '+82', postalLabel: 'Postal Code', regionLabel: 'Province / City' },
  { code: 'HK', name: 'Hong Kong', dialCode: '+852', postalLabel: 'Postal Code (Optional)', regionLabel: 'District' },
  { code: 'SA', name: 'Saudi Arabia', dialCode: '+966', postalLabel: 'Postal Code', regionLabel: 'Province' },
  { code: 'QA', name: 'Qatar', dialCode: '+974', postalLabel: 'PO Box / Postal Code', regionLabel: 'Municipality' },
  { code: 'KW', name: 'Kuwait', dialCode: '+965', postalLabel: 'Postal Code', regionLabel: 'Governorate' },
  { code: 'OM', name: 'Oman', dialCode: '+968', postalLabel: 'Postal Code', regionLabel: 'Governorate' },
  { code: 'BH', name: 'Bahrain', dialCode: '+973', postalLabel: 'Postal Code', regionLabel: 'Governorate' },
  { code: 'NZ', name: 'New Zealand', dialCode: '+64', postalLabel: 'Postcode', regionLabel: 'Region' },
  { code: 'IE', name: 'Ireland', dialCode: '+353', postalLabel: 'Eircode / Postal Code', regionLabel: 'County' },
  { code: 'AT', name: 'Austria', dialCode: '+43', postalLabel: 'Postal Code', regionLabel: 'State' },
  { code: 'PT', name: 'Portugal', dialCode: '+351', postalLabel: 'Postal Code', regionLabel: 'District' },
  { code: 'PL', name: 'Poland', dialCode: '+48', postalLabel: 'Postal Code', regionLabel: 'Voivodeship' },
  { code: 'MY', name: 'Malaysia', dialCode: '+60', postalLabel: 'Postcode', regionLabel: 'State' },
  { code: 'TH', name: 'Thailand', dialCode: '+66', postalLabel: 'Postal Code', regionLabel: 'Province' },
  { code: 'ID', name: 'Indonesia', dialCode: '+62', postalLabel: 'Postal Code', regionLabel: 'Province' },
  { code: 'ZA', name: 'South Africa', dialCode: '+27', postalLabel: 'Postal Code', regionLabel: 'Province' },
  { code: 'BR', name: 'Brazil', dialCode: '+55', postalLabel: 'CEP / Postal Code', regionLabel: 'State' },
  { code: 'MX', name: 'Mexico', dialCode: '+52', postalLabel: 'Postal Code', regionLabel: 'State' },
  { code: 'IL', name: 'Israel', dialCode: '+972', postalLabel: 'Postal Code', regionLabel: 'District' },
  { code: 'TR', name: 'Turkey', dialCode: '+90', postalLabel: 'Postal Code', regionLabel: 'Province' },
  { code: 'GR', name: 'Greece', dialCode: '+30', postalLabel: 'Postal Code', regionLabel: 'Region' },
  { code: 'FI', name: 'Finland', dialCode: '+358', postalLabel: 'Postal Code', regionLabel: 'Region' },
  { code: 'CN', name: 'China', dialCode: '+86', postalLabel: 'Postal Code', regionLabel: 'Province' },
  { code: 'EG', name: 'Egypt', dialCode: '+20', postalLabel: 'Postal Code', regionLabel: 'Governorate' },
];

export function findCountry(code: string): CountryOption {
  return (
    INTERNATIONAL_COUNTRIES.find(c => c.code === code) ?? {
      code: code || 'IN',
      name: code || 'India',
      dialCode: '+91',
      postalLabel: 'Postal / ZIP Code',
      regionLabel: 'State / Province / Region',
    }
  );
}

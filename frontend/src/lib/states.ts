/** Indian states and union territories with their GST state codes. */
export const STATES: { code: string; name: string }[] = [
  { code: '01', name: 'Jammu and Kashmir' },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '03', name: 'Punjab' },
  { code: '04', name: 'Chandigarh' },
  { code: '05', name: 'Uttarakhand' },
  { code: '06', name: 'Haryana' },
  { code: '07', name: 'Delhi' },
  { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '10', name: 'Bihar' },
  { code: '11', name: 'Sikkim' },
  { code: '12', name: 'Arunachal Pradesh' },
  { code: '13', name: 'Nagaland' },
  { code: '14', name: 'Manipur' },
  { code: '15', name: 'Mizoram' },
  { code: '16', name: 'Tripura' },
  { code: '17', name: 'Meghalaya' },
  { code: '18', name: 'Assam' },
  { code: '19', name: 'West Bengal' },
  { code: '20', name: 'Jharkhand' },
  { code: '21', name: 'Odisha' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '24', name: 'Gujarat' },
  { code: '26', name: 'Dadra and Nagar Haveli and Daman and Diu' },
  { code: '27', name: 'Maharashtra' },
  { code: '29', name: 'Karnataka' },
  { code: '30', name: 'Goa' },
  { code: '31', name: 'Lakshadweep' },
  { code: '32', name: 'Kerala' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '34', name: 'Puducherry' },
  { code: '35', name: 'Andaman and Nicobar Islands' },
  { code: '36', name: 'Telangana' },
  { code: '37', name: 'Andhra Pradesh' },
  { code: '38', name: 'Ladakh' },
];

export const OTHER_COUNTRY = '96';

export const stateName = (code: string) =>
  code === OTHER_COUNTRY ? 'Outside India' : STATES.find((s) => s.code === code)?.name ?? '';

export const stateOptions = STATES.map((s) => ({ value: s.code, label: `${s.name} (${s.code})` }));

export const placeOfSupplyOptions = [
  ...stateOptions,
  { value: OTHER_COUNTRY, label: 'Outside India (export)' },
];

export const COUNTRIES = [
  'India', 'United States', 'United Kingdom', 'United Arab Emirates', 'Singapore', 'Australia',
  'Canada', 'Germany', 'Netherlands', 'Saudi Arabia', 'Qatar', 'Oman', 'Kenya', 'South Africa',
  'New Zealand', 'Malaysia', 'Other',
];

export const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD'];

export const INDUSTRIES = [
  'Apparel & Fashion', 'Automotive', 'Chemicals', 'Construction', 'Consulting', 'Education',
  'Electrical & Electronics', 'Engineering', 'FMCG', 'Financial Services', 'Healthcare',
  'Hospitality', 'IT & Software', 'Logistics', 'Manufacturing', 'Media & Research',
  'Pharmaceuticals', 'Real Estate', 'Retail', 'Textiles', 'Other',
];

export const UNITS = ['HRS', 'JOB', 'DAYS', 'MONTHS', 'NOS', 'USERS', 'LICENSE', 'PCS'];

export const GST_RATES = ['0', '5', '12', '18', '28'];

import dayjs from 'dayjs';

const SYMBOLS: Record<string, string> = {
  INR: '₹', USD: '$', EUR: '€', GBP: '£', AED: 'AED ', SGD: 'S$', AUD: 'A$', CAD: 'C$',
};

/** ₹1,47,264.00 — Indian digit grouping for INR, western grouping otherwise. */
export function money(value: number, currency = 'INR', opts: { decimals?: boolean } = {}) {
  const decimals = opts.decimals ?? true;
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  const n = new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals ? 2 : 0,
    maximumFractionDigits: decimals ? 2 : 0,
  }).format(Math.abs(value || 0));
  return `${value < 0 ? '−' : ''}${SYMBOLS[currency] ?? `${currency} `}${n}`;
}

export const fmtDate = (d?: string | null) => (d ? dayjs(d).format('MMM DD, YYYY') : '-');
export const isoDate = (d: Date | string | null | undefined) => (d ? dayjs(d).format('YYYY-MM-DD') : null);

export function fiscalYear(d: Date | string) {
  const x = dayjs(d);
  const start = x.month() >= 3 ? x.year() : x.year() - 1;
  return `${String(start % 100).padStart(2, '0')}-${String((start + 1) % 100).padStart(2, '0')}`;
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
  'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function below100(n: number) {
  return n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`;
}
function below1000(n: number) {
  const h = Math.floor(n / 100);
  const r = n % 100;
  return [h ? `${ONES[h]} Hundred` : '', r ? below100(r) : ''].filter(Boolean).join(' ');
}

/** Indian system: 147264 -> "One Lakh Forty Seven Thousand Two Hundred Sixty Four". */
export function inWords(amount: number, currency = 'INR') {
  const whole = Math.floor(Math.abs(amount));
  const fraction = Math.round((Math.abs(amount) - whole) * 100);
  const parts: string[] = [];
  let n = whole;
  const crore = Math.floor(n / 1e7); n %= 1e7;
  const lakh = Math.floor(n / 1e5); n %= 1e5;
  const thousand = Math.floor(n / 1e3); n %= 1e3;
  if (crore) parts.push(`${crore >= 100 ? below1000(crore) : below100(crore)} Crore`);
  if (lakh) parts.push(`${below100(lakh)} Lakh`);
  if (thousand) parts.push(`${below100(thousand)} Thousand`);
  if (n) parts.push(below1000(n));
  const [unit, sub] = currency === 'INR' ? ['Rupees', 'Paise'] : [currency, 'Cents'];
  const main = `${unit} ${parts.join(' ') || 'Zero'}`;
  return `${main}${fraction ? ` and ${below100(fraction)} ${sub}` : ''} Only`;
}

export function initials(name: string) {
  return (name.trim()[0] ?? '?').toUpperCase();
}

export function downloadCsv(filename: string, rows: (string | number | null | undefined)[][]) {
  const esc = (v: string | number | null | undefined) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const blob = new Blob([rows.map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

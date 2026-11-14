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

/** Mirrors backend/app/gst.py so the live preview matches what the server saves. */
import { OTHER_COUNTRY } from './states';

export type SupplyType = 'intra' | 'inter' | 'export';

export interface LineInput {
  quantity: number | string;
  rate: number | string;
  gst_rate: number | string;
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function supplyType(businessState: string, placeOfSupply: string): SupplyType {
  if (placeOfSupply === OTHER_COUNTRY) return 'export';
  if (businessState && placeOfSupply && businessState !== placeOfSupply) return 'inter';
  return 'intra';
}

export function computeTotals(items: LineInput[], kind: SupplyType) {
  let cgst = 0;
  let sgst = 0;
  let igst = 0;
  const lines = items.map((it) => {
    const amount = round2(Number(it.quantity || 0) * Number(it.rate || 0));
    const rate = Number(it.gst_rate || 0);
    let tax = 0;
    if (kind === 'intra') {
      const half = round2((amount * rate) / 200);
      cgst += half;
      sgst += half;
      tax = half * 2;
    } else if (kind === 'inter') {
      tax = round2((amount * rate) / 100);
      igst += tax;
    }
    return { amount, tax: round2(tax), total: round2(amount + tax) };
  });
  const subtotal = round2(lines.reduce((s, l) => s + l.amount, 0));
  cgst = round2(cgst);
  sgst = round2(sgst);
  igst = round2(igst);
  return { lines, subtotal, cgst, sgst, igst, total: round2(subtotal + cgst + sgst + igst) };
}

import { useEffect, useState } from 'react';

import type { Business, ClientInput, DocType, Invoice, InvoiceStatus } from '../api';
import { fmtDate } from '../lib/format';
import { OTHER_COUNTRY, stateName } from '../lib/states';

/*
 * The printed invoice. Its layout, colours, type sizes and spacing follow the reference
 * Refrens PDF (US Legal page, Open Sans, purple #6539C0); every size in styles.css under
 * "the invoice sheet" is in points measured from that file.
 */

export interface DocLine {
  name: string;
  description: string;
  hsn_sac: string;
  quantity: number;
  unit: string;
  rate: number;
  gst_rate: number;
  amount: number;
  tax: number;
  total: number;
}

export interface DocView {
  doc_type: DocType;
  number: string;
  issue_date: string | null;
  due_date: string | null;
  po_number: string;
  po_date: string | null;
  currency: string;
  business: Partial<Business>;
  client: Partial<ClientInput>;
  place_of_supply: string;
  supply_type: 'intra' | 'inter' | 'export';
  items: DocLine[];
  subtotal: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
  notes_title?: string;
  notes: string;
  terms?: string; // no longer printed; kept so older invoices still type-check
  show_bank_details: boolean;
  status?: InvoiceStatus;
  paid?: number;
  balance?: number;
}

export function docFromInvoice(inv: Invoice): DocView {
  return {
    ...inv,
    business: inv.business_snapshot,
    client: inv.client_snapshot,
  };
}

type PartyLike = Partial<Omit<ClientInput & Business, 'default_due_days'>>;

const SYMBOLS: Record<string, string> = { INR: '₹', USD: '$', EUR: '€', GBP: '£', AED: 'AED ' };

/** Amount with its currency sign; whole rates print without paise, like the reference. */
function Amount({ value, currency, whole }: { value: number; currency: string; whole?: boolean }) {
  const v = Number(value) || 0;
  const decimals = whole && Number.isInteger(v) ? 0 : 2;
  const n = new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: 2,
  }).format(Math.abs(v));
  return (
    <span className="doc-amt">
      {v < 0 && '−'}
      <span className="doc-cur">{SYMBOLS[currency] ?? `${currency} `}</span>
      {n}
    </span>
  );
}

/**
 * An uploaded image that renders nothing (not the browser's empty "broken image" box) when the
 * file can't be displayed, e.g. a HEIC photo or a damaged upload.
 */
function SafeImg({ src, alt, className, fallback = null }: { src: string; alt: string; className?: string; fallback?: React.ReactNode }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  return failed ? <>{fallback}</> : <img className={className} src={src} alt={alt} onError={() => setFailed(true)} />;
}

function addressLines(a: PartyLike) {
  const lines: string[] = [];
  if (a.street) lines.push(...a.street.split('\n').filter(Boolean).map((l) => `${l.replace(/,\s*$/, '')},`));
  if (a.city) lines.push(`${a.city},`);
  const state = a.state || (a.state_code ? stateName(a.state_code) : '');
  const region = [state, a.country].filter(Boolean).join(', ');
  if (region || a.pincode) lines.push([region, a.pincode].filter(Boolean).join(' - '));
  return lines;
}

function Party({ title, p, client }: { title: string; p: PartyLike; client?: boolean }) {
  return (
    <div className="doc-box doc-party">
      <h2 className="doc-h2">{title}</h2>
      <div className="doc-b">{p.name || <span className="doc-muted">Choose a client</span>}</div>
      {addressLines(p).map((l, i) => (
        <div key={i}>{l}</div>
      ))}
      {p.gstin && (
        <div>
          <span className="doc-b">GSTIN:</span> {p.gstin}
        </div>
      )}
      {p.pan && (
        <div>
          <span className="doc-b">PAN:</span> {p.pan}
        </div>
      )}
      {client && p.show_email_on_invoice && p.email && (
        <div>
          <span className="doc-b">Email:</span> {p.email}
        </div>
      )}
      {client && p.show_phone_on_invoice && p.phone && (
        <div>
          <span className="doc-b">Phone:</span> {p.phone}
        </div>
      )}
    </div>
  );
}

export function InvoiceDocument({ doc }: { doc: DocView }) {
  const b = doc.business;
  const c = doc.client;
  const cur = doc.currency;
  const taxed = doc.supply_type !== 'export';
  const proforma = doc.doc_type === 'proforma';
  const title = proforma ? 'Proforma Invoice' : 'Invoice';
  const showBank = doc.show_bank_details && !!(b.bank_account_number || b.upi_id);
  const notes = doc.notes.trim()
    ? (
        <section className="doc-note" data-under-bank={showBank || undefined}>
          <h2 className="doc-h3">{doc.notes_title?.trim() || 'Notes'}</h2>
          <p>{doc.notes.trim()}</p>
        </section>
      )
    : null;
  const place =
    doc.place_of_supply === OTHER_COUNTRY
      ? 'Outside India (96)'
      : doc.place_of_supply
        ? `${stateName(doc.place_of_supply)} (${doc.place_of_supply})`
        : '-';

  const totals = (
    <>
      <div className="doc-totals">
        <div>Amount</div>
        <div className="r"><Amount value={doc.subtotal} currency={cur} /></div>
        {doc.supply_type === 'intra' && (
          <>
            <div>CGST</div>
            <div className="r"><Amount value={doc.cgst} currency={cur} /></div>
            <div>SGST</div>
            <div className="r"><Amount value={doc.sgst} currency={cur} /></div>
          </>
        )}
        {doc.supply_type === 'inter' && (
          <>
            <div>IGST</div>
            <div className="r"><Amount value={doc.igst} currency={cur} /></div>
          </>
        )}
      </div>
      <div className="doc-grand">
        <div>Total ({cur})</div>
        <div className="r"><Amount value={doc.total} currency={cur} /></div>
      </div>
    </>
  );

  return (
    <div className="doc">
      <article className="doc-card" aria-label={`${title} ${doc.number}`}>
        <header className="doc-head">
          <div>
            <h1 className="doc-title">{title}</h1>
            <dl className="doc-meta">
              <dt>{proforma ? 'Proforma Invoice No' : 'Invoice No'}</dt>
              <dd>{doc.number || '-'}</dd>
              <dt>{proforma ? 'Proforma Invoice Date' : 'Invoice Date'}</dt>
              <dd>{fmtDate(doc.issue_date)}</dd>
              {doc.due_date && (
                <>
                  <dt>Due Date</dt>
                  <dd>{fmtDate(doc.due_date)}</dd>
                </>
              )}
              <dt>PO No.</dt>
              <dd>{doc.po_number || '-'}</dd>
              <dt>PO Date</dt>
              <dd>{doc.po_date ? fmtDate(doc.po_date) : '-'}</dd>
            </dl>
          </div>
          {b.logo && <SafeImg className="doc-logo" src={b.logo} alt={b.name ?? ''} />}
        </header>

        <section className="doc-parties">
          <Party title="Billed By" p={b} />
          <Party title="Billed To" p={c} client />
        </section>

        <div className="doc-supply">
          <div>
            <span className="doc-b">Country of Supply:</span> {c.country || 'India'}
          </div>
          <div>
            <span className="doc-b">Place of Supply:</span> {place}
          </div>
        </div>

        <div className="doc-items-wrap">
          <table className="doc-items">
            <colgroup>
              <col style={{ width: '20.2pt' }} />
              <col />
              <col style={{ width: '54pt' }} />
              <col style={{ width: '32.2pt' }} />
              <col style={{ width: '59.2pt' }} />
              <col style={{ width: '73.6pt' }} />
              {taxed && <col style={{ width: '33pt' }} />}
              <col style={{ width: '73.4pt' }} />
            </colgroup>
            <thead>
              <tr>
                <th />
                <th className="l">Item</th>
                <th>Quantity</th>
                <th>Unit</th>
                <th>Rate</th>
                <th>Amount</th>
                {taxed && <th>GST %</th>}
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {doc.items.map((it, i) => (
                <tr key={i}>
                  <td className="l">{i + 1}.</td>
                  <td className="l">
                    {it.name || <span className="doc-muted">Item name</span>}
                    {it.hsn_sac && <span className="doc-small doc-hsn">HSN/SAC: {it.hsn_sac}</span>}
                    {it.description && <div className="doc-small doc-desc">{it.description}</div>}
                  </td>
                  <td>{Number(it.quantity).toLocaleString('en-IN')}</td>
                  <td>{it.unit}</td>
                  <td>
                    <Amount value={it.rate} currency={cur} whole />
                  </td>
                  <td>
                    <Amount value={it.amount} currency={cur} />
                  </td>
                  {taxed && <td>{Number(it.gst_rate)}%</td>}
                  <td>
                    <Amount value={it.total} currency={cur} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/*
          Bank details (left) and totals (right), then the signature under the totals. The notes
          start beside the signature (under the bank box when it is shown), wrap around it, and
          use the full width once they are past it. Floats do this; a grid can't.
        */}
        <section className="doc-lower">
          {showBank ? (
            <div className="doc-box doc-bank">
              <h2 className="doc-h3">Bank Details</h2>
              <dl>
                {b.bank_account_name && (<><dt>Account Name</dt><dd>{b.bank_account_name}</dd></>)}
                {b.bank_account_number && (<><dt>Account Number</dt><dd>{b.bank_account_number}</dd></>)}
                {b.bank_ifsc && (<><dt>IFSC</dt><dd>{b.bank_ifsc}</dd></>)}
                {b.bank_account_type && b.bank_account_number && (<><dt>Account Type</dt><dd>{b.bank_account_type}</dd></>)}
                {b.bank_name && (<><dt>Bank</dt><dd>{b.bank_name}</dd></>)}
                {b.upi_id && (<><dt>UPI</dt><dd>{b.upi_id}</dd></>)}
              </dl>
            </div>
          ) : (
            notes && (
              // Holds the left side down to where the totals end, so the notes start level with
              // the signature. An invisible copy of the totals gives exactly their height.
              <div className="doc-totals-spacer" aria-hidden>
                {totals}
              </div>
            )
          )}
          <div className="doc-lower-right">
            {totals}
            <div className="doc-sign">
              {b.signature ? (
                <SafeImg src={b.signature} alt="Signature" fallback={<div className="doc-sign-space" />} />
              ) : (
                <div className="doc-sign-space" />
              )}
              <div>{b.signature_label || 'Authorised Signatory'}</div>
            </div>
          </div>
          {notes}
        </section>
      </article>
    </div>
  );
}

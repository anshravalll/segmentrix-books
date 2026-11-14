import type { Business, ClientInput, DocType, Invoice, InvoiceStatus } from '../api';
import { fmtDate, inWords, money } from '../lib/format';
import { OTHER_COUNTRY, stateName } from '../lib/states';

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
  notes: string;
  terms: string;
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

function addressLines(a: PartyLike) {
  const region = [a.city, a.state || (a.state_code ? stateName(a.state_code) : '')]
    .filter(Boolean)
    .join(', ');
  const tail = [region, a.country].filter(Boolean).join(', ');
  return [a.street, tail ? `${tail}${a.pincode ? ` - ${a.pincode}` : ''}` : a.pincode].filter(Boolean);
}

function Party({ label, p, showContact }: { label: string; p: PartyLike; showContact?: boolean }) {
  const email = showContact === undefined ? p.email : p.show_email_on_invoice ? p.email : '';
  const phone = showContact === undefined ? p.phone : p.show_phone_on_invoice ? p.phone : '';
  return (
    <div>
      <div className="doc-label">{label}</div>
      <div className="doc-party-name">{p.name || <span style={{ color: '#9aa1b9' }}>Choose a client</span>}</div>
      {addressLines(p).map((l, i) => (
        <div key={i} style={{ whiteSpace: 'pre-line' }}>{l}</div>
      ))}
      {p.gstin && (
        <div>
          GSTIN <b style={{ fontWeight: 500 }}>{p.gstin}</b>
        </div>
      )}
      {p.pan && (
        <div>
          PAN <b style={{ fontWeight: 500 }}>{p.pan}</b>
        </div>
      )}
      {email && <div>{email}</div>}
      {phone && <div>{phone}</div>}
    </div>
  );
}

const uniformRate = (items: DocLine[]) => {
  const rates = new Set(items.map((i) => Number(i.gst_rate)));
  return rates.size === 1 ? [...rates][0] : null;
};

export function InvoiceDocument({ doc }: { doc: DocView }) {
  const b = doc.business;
  const c = doc.client;
  const cur = doc.currency;
  const rate = uniformRate(doc.items);
  const taxed = doc.supply_type !== 'export';
  const title = doc.doc_type === 'proforma' ? 'Proforma invoice' : taxed && b.gstin ? 'Tax invoice' : 'Invoice';
  const showBank = doc.show_bank_details && (b.bank_account_number || b.upi_id);
  const pct = (r: number | null, half = false) => (r === null ? '' : ` ${half ? r / 2 : r}%`);

  return (
    <article className="doc" aria-label={`${title} ${doc.number}`}>
      <header className="doc-head">
        <div className="doc-brand">
          {b.logo ? <img src={b.logo} alt={b.name} /> : <div className="doc-brand-name">{b.name || 'Your business'}</div>}
        </div>
        <div className="doc-title">
          <h1>{title}</h1>
          <dl className="doc-meta">
            <dt>Number</dt>
            <dd>{doc.number || '—'}</dd>
            <dt>Date</dt>
            <dd>{fmtDate(doc.issue_date)}</dd>
            {doc.due_date && (
              <>
                <dt>Due date</dt>
                <dd>{fmtDate(doc.due_date)}</dd>
              </>
            )}
            {doc.po_number && (
              <>
                <dt>PO number</dt>
                <dd>{doc.po_number}</dd>
              </>
            )}
            {doc.po_date && (
              <>
                <dt>PO date</dt>
                <dd>{fmtDate(doc.po_date)}</dd>
              </>
            )}
          </dl>
          {doc.status === 'paid' && <span className="doc-stamp" style={{ color: '#18794e' }}>Paid</span>}
          {doc.status === 'cancelled' && <span className="doc-stamp" style={{ color: '#b42318' }}>Cancelled</span>}
        </div>
      </header>

      <section className="doc-parties">
        <Party label="Billed by" p={b} />
        <Party label="Billed to" p={c} showContact />
      </section>

      <div className="doc-supply">
        <span>
          Country of supply <b>{c.country || 'India'}</b>
        </span>
        <span>
          Place of supply{' '}
          <b>
            {doc.place_of_supply === OTHER_COUNTRY
              ? 'Outside India'
              : doc.place_of_supply
                ? `${stateName(doc.place_of_supply)} (${doc.place_of_supply})`
                : '-'}
          </b>
        </span>
      </div>

      <table className="doc-items">
        <thead>
          <tr>
            <th style={{ width: 28 }}>#</th>
            <th>Item</th>
            <th className="r">Qty</th>
            <th className="r">Rate</th>
            <th className="r">Amount</th>
            {taxed && <th className="r">GST</th>}
            <th className="r">Total</th>
          </tr>
        </thead>
        <tbody>
          {doc.items.map((it, i) => (
            <tr key={i}>
              <td>{i + 1}.</td>
              <td>
                <div style={{ fontWeight: 500 }}>{it.name || <span style={{ color: '#9aa1b9' }}>Item name</span>}</div>
                {it.hsn_sac && <div className="item-sub">HSN/SAC {it.hsn_sac}</div>}
                {it.description && <div className="item-desc">{it.description}</div>}
              </td>
              <td className="r">
                {Number(it.quantity).toLocaleString('en-IN')} {it.unit}
              </td>
              <td className="r">{money(Number(it.rate), cur)}</td>
              <td className="r">{money(it.amount, cur)}</td>
              {taxed && <td className="r">{Number(it.gst_rate)}%</td>}
              <td className="r">{money(it.total, cur)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <section className="doc-lower">
        <div>
          {showBank && (
            <>
              <div className="doc-label">Bank details</div>
              <dl className="doc-bank">
                {b.bank_account_name && (<><dt>Account name</dt><dd>{b.bank_account_name}</dd></>)}
                {b.bank_account_number && (<><dt>Account number</dt><dd>{b.bank_account_number}</dd></>)}
                {b.bank_ifsc && (<><dt>IFSC</dt><dd>{b.bank_ifsc}</dd></>)}
                {b.bank_account_type && b.bank_account_number && (<><dt>Account type</dt><dd>{b.bank_account_type}</dd></>)}
                {b.bank_name && (<><dt>Bank</dt><dd>{b.bank_name}</dd></>)}
                {b.upi_id && (<><dt>UPI</dt><dd>{b.upi_id}</dd></>)}
              </dl>
            </>
          )}
        </div>
        <div>
          <table className="doc-totals">
            <tbody>
              <tr>
                <td>Amount</td>
                <td>{money(doc.subtotal, cur)}</td>
              </tr>
              {doc.supply_type === 'intra' && (
                <>
                  <tr>
                    <td>CGST{pct(rate, true)}</td>
                    <td>{money(doc.cgst, cur)}</td>
                  </tr>
                  <tr>
                    <td>SGST{pct(rate, true)}</td>
                    <td>{money(doc.sgst, cur)}</td>
                  </tr>
                </>
              )}
              {doc.supply_type === 'inter' && (
                <tr>
                  <td>IGST{pct(rate)}</td>
                  <td>{money(doc.igst, cur)}</td>
                </tr>
              )}
              <tr className="grand">
                <td>Total ({cur})</td>
                <td>{money(doc.total, cur)}</td>
              </tr>
              {!!doc.paid && doc.doc_type === 'invoice' && (
                <>
                  <tr>
                    <td>Received</td>
                    <td>{money(doc.paid, cur)}</td>
                  </tr>
                  <tr>
                    <td style={{ fontWeight: 600 }}>Balance due</td>
                    <td style={{ fontWeight: 600 }}>{money(doc.balance ?? 0, cur)}</td>
                  </tr>
                </>
              )}
            </tbody>
          </table>
          <div className="doc-words">{inWords(doc.total, cur)}</div>
          {doc.supply_type === 'export' && (
            <div className="doc-words">Supply meant for export under LUT without payment of IGST.</div>
          )}
          <div className="doc-sign">
            {b.signature ? <img src={b.signature} alt="Signature" /> : <div style={{ height: 56 }} />}
            <div className="doc-sign-line">{b.signature_label || 'Authorised Signatory'}</div>
          </div>
        </div>
      </section>

      {doc.notes && (
        <section className="doc-section">
          <div className="doc-label">Notes</div>
          <p>{doc.notes}</p>
        </section>
      )}
      {doc.terms && (
        <section className="doc-section">
          <div className="doc-label">Terms and conditions</div>
          <p>{doc.terms}</p>
        </section>
      )}

      <footer className="doc-foot">
        <span>{b.name}</span>
        <span>{[b.email, b.phone, b.website].filter(Boolean).join('   ')}</span>
      </footer>
    </article>
  );
}

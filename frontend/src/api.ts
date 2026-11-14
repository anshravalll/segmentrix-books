// Typed client for the FastAPI backend.

export const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (typeof data.detail === 'string') message = data.detail;
      else if (Array.isArray(data.detail)) {
        message = data.detail
          .map((d: { msg: string }) => d.msg.replace(/^Value error, /, ''))
          .join('. ');
      }
    } catch {
      /* not JSON */
    }
    throw new ApiError(res.status, message);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

const qs = (params: Record<string, string | number | boolean | null | undefined>) => {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  });
  const s = p.toString();
  return s ? `?${s}` : '';
};

// ------------------------------------------------------------------ types

export interface Business {
  id?: number;
  name: string;
  street: string;
  city: string;
  state: string;
  state_code: string;
  pincode: string;
  country: string;
  gstin: string;
  pan: string;
  email: string;
  phone: string;
  website: string;
  logo: string | null;
  signature: string | null;
  signature_label: string;
  bank_account_name: string;
  bank_account_number: string;
  bank_ifsc: string;
  bank_account_type: string;
  bank_name: string;
  upi_id: string;
  invoice_prefix: string;
  proforma_prefix: string;
  default_due_days: number;
  default_terms: string;
  default_notes: string;
}

export interface Address {
  name?: string;
  street: string;
  city: string;
  state_code: string;
  pincode: string;
  country: string;
}

export interface CustomField {
  label: string;
  value: string;
}

export interface ClientInput {
  kind: 'client' | 'prospect';
  name: string;
  industry: string;
  logo: string | null;
  currency: string;
  gstin: string;
  pan: string;
  entity_type: 'company' | 'individual';
  tax_treatment: string;
  street: string;
  city: string;
  state: string;
  state_code: string;
  pincode: string;
  country: string;
  shipping_addresses: Address[];
  alias: string;
  email: string;
  phone: string;
  show_email_on_invoice: boolean;
  show_phone_on_invoice: boolean;
  default_due_days: number | null;
  notes: string;
  custom_fields: CustomField[];
}

export interface Client extends ClientInput {
  id: number;
  unique_key: string;
  archived: boolean;
  created_at: string;
  invoice_count: number;
  total_invoiced: number;
  outstanding: number;
}

export interface Contact {
  id?: number;
  client_id?: number;
  name: string;
  designation: string;
  email: string;
  phone: string;
  is_primary: boolean;
}

export type DocType = 'invoice' | 'proforma';
export type InvoiceStatus =
  | 'unpaid' | 'partial' | 'paid' | 'overdue' | 'cancelled' | 'open' | 'converted';

export interface ItemInput {
  name: string;
  description: string;
  hsn_sac: string;
  quantity: number;
  unit: string;
  rate: number;
  gst_rate: number;
}

export interface Item extends ItemInput {
  id: number;
  position: number;
  amount: number;
  tax: number;
  total: number;
}

export interface Payment {
  id: number;
  invoice_id: number;
  paid_on: string;
  amount: number;
  tds: number;
  method: string;
  reference: string;
  note: string;
}

export interface InvoiceRow {
  id: number;
  doc_type: DocType;
  number: string;
  client_id: number;
  client_name: string;
  issue_date: string;
  due_date: string | null;
  currency: string;
  subtotal: number;
  total: number;
  paid: number;
  balance: number;
  status: InvoiceStatus;
  last_paid_on: string | null;
  deleted: boolean;
}

export interface Invoice extends InvoiceRow {
  fiscal_year: string;
  client_snapshot: Partial<ClientInput>;
  business_snapshot: Business;
  po_number: string;
  po_date: string | null;
  place_of_supply: string;
  supply_type: 'intra' | 'inter' | 'export';
  notes_title: string;
  notes: string;
  terms: string;
  show_bank_details: boolean;
  cgst: number;
  sgst: number;
  igst: number;
  cancelled: boolean;
  converted_from_id: number | null;
  converted_to_id: number | null;
  items: Item[];
  payments: Payment[];
  created_at: string;
  updated_at: string;
}

export interface InvoiceInput {
  doc_type: DocType;
  number: string | null;
  client_id: number;
  issue_date: string;
  due_date: string | null;
  po_number: string;
  po_date: string | null;
  currency: string;
  place_of_supply: string;
  notes_title: string;
  notes: string;
  terms?: string; // no longer edited or printed
  show_bank_details: boolean;
  items: ItemInput[];
}

export interface Summary {
  currency: string;
  invoiced: number;
  collected: number;
  outstanding: number;
  overdue: number;
  overdue_count: number;
  unpaid_count: number;
}

export interface StatementLine {
  date: string;
  kind: 'invoice' | 'payment' | 'tds';
  reference: string;
  invoice_id: number;
  debit: number;
  credit: number;
  balance: number;
}

export interface Statement {
  client_id: number;
  lines: StatementLine[];
  invoiced: number;
  received: number;
  balance: number;
}

export interface InvoiceFilters {
  doc_type?: DocType;
  status?: string;
  client_id?: number | null;
  date_from?: string | null;
  date_to?: string | null;
  q?: string;
  deleted?: boolean;
}

// ------------------------------------------------------------------ calls

export const api = {
  business: () => request<Business>('GET', '/api/business'),
  saveBusiness: (b: Business) => request<Business>('PUT', '/api/business', b),

  clients: (p: { status?: string; kind?: string; q?: string } = {}) =>
    request<Client[]>('GET', `/api/clients${qs(p)}`),
  client: (id: number) => request<Client>('GET', `/api/clients/${id}`),
  createClient: (c: ClientInput) => request<Client>('POST', '/api/clients', c),
  updateClient: (id: number, c: ClientInput) => request<Client>('PUT', `/api/clients/${id}`, c),
  archiveClient: (id: number) => request<Client>('POST', `/api/clients/${id}/archive`),
  restoreClient: (id: number) => request<Client>('POST', `/api/clients/${id}/restore`),
  deleteClient: (id: number) => request<void>('DELETE', `/api/clients/${id}`),
  clientInvoices: (id: number) => request<InvoiceRow[]>('GET', `/api/clients/${id}/invoices`),
  statement: (id: number) => request<Statement>('GET', `/api/clients/${id}/statement`),

  contacts: (clientId: number) => request<Contact[]>('GET', `/api/clients/${clientId}/contacts`),
  createContact: (clientId: number, c: Contact) =>
    request<Contact>('POST', `/api/clients/${clientId}/contacts`, c),
  updateContact: (id: number, c: Contact) => request<Contact>('PUT', `/api/contacts/${id}`, c),
  deleteContact: (id: number) => request<void>('DELETE', `/api/contacts/${id}`),

  invoices: (f: InvoiceFilters = {}) => request<InvoiceRow[]>('GET', `/api/invoices${qs({ ...f })}`),
  summary: (p: { date_from?: string | null; date_to?: string | null } = {}) =>
    request<Summary>('GET', `/api/invoices/summary${qs(p)}`),
  nextNumber: (doc_type: DocType, issue_date: string) =>
    request<{ number: string; fiscal_year: string; sequence: number }>(
      'GET', `/api/invoices/next-number${qs({ doc_type, issue_date })}`,
    ),
  invoice: (id: number) => request<Invoice>('GET', `/api/invoices/${id}`),
  createInvoice: (i: InvoiceInput) => request<Invoice>('POST', '/api/invoices', i),
  updateInvoice: (id: number, i: InvoiceInput) => request<Invoice>('PUT', `/api/invoices/${id}`, i),
  deleteInvoice: (id: number) => request<Invoice>('DELETE', `/api/invoices/${id}`),
  restoreInvoice: (id: number) => request<Invoice>('POST', `/api/invoices/${id}/restore`),
  purgeInvoice: (id: number) => request<void>('DELETE', `/api/invoices/${id}/permanent`),
  cancelInvoice: (id: number) => request<Invoice>('POST', `/api/invoices/${id}/cancel`),
  reopenInvoice: (id: number) => request<Invoice>('POST', `/api/invoices/${id}/reopen`),
  duplicateInvoice: (id: number) => request<Invoice>('POST', `/api/invoices/${id}/duplicate`),
  convertProforma: (id: number) => request<Invoice>('POST', `/api/invoices/${id}/convert`),

  addPayment: (invoiceId: number, p: Omit<Payment, 'id' | 'invoice_id'>) =>
    request<Payment>('POST', `/api/invoices/${invoiceId}/payments`, p),
  deletePayment: (id: number) => request<void>('DELETE', `/api/payments/${id}`),
};

# Segmentrix Books

Client and invoice management for Segmentrix Solutions LLP: GST invoices, proforma invoices, payments and client statements.

- **frontend/**: React 18, TypeScript, Vite, [Mantine 7](https://mantine.dev) components, TanStack Query
- **backend/**: Python FastAPI, SQLModel (SQLAlchemy), SQLite by default

## Run it locally

You need Python 3.11+ (tested on 3.13 and 3.14) and Node 20+.

```bash
# 1. API (http://127.0.0.1:8000, docs at /docs)
cd backend
python -m venv .venv
.venv/bin/pip install -r requirements.txt        # Windows: .venv\Scripts\pip
.venv/bin/python seed.py                         # optional: fictional demo data (see below)
.venv/bin/uvicorn app.main:app --reload --port 8000
```

```bash
# 2. Web app (http://localhost:5173, forwards /api to the backend)
cd frontend
npm install
npm run dev
```

For a single process in production, run `npm run build` in `frontend/`; FastAPI then serves `frontend/dist` itself, so only `uvicorn app.main:app --host 0.0.0.0 --port 8000` is needed.

Tests: `cd backend && .venv/bin/python -m pytest`.

## Demo data

`backend/seed_data.json` is **fictional**: every GSTIN, PAN, bank account, phone number and email in it is made up. It loads a connected data set:

- business profile (Vadodara, Gujarat) with bank and UPI details and default terms
- 7 clients: same-state (CGST + SGST), other-state (IGST), an overseas USD client (export), an unregistered client, a prospect and an archived client, each with contacts
- 11 invoices and 2 proforma invoices covering every status: paid (with 10% TDS), part-paid, unpaid, overdue, cancelled, deleted, a previous financial year, and a proforma converted into an invoice

Running `seed.py` twice is safe: existing clients and numbers are skipped. To load your own data, put it in `backend/seed_data.local.json` (gitignored) and run `.venv/bin/python seed.py seed_data.local.json`.

![Invoices](docs/screens/1-invoices.png)
![New invoice with live preview](docs/screens/2-new-invoice.png)
![Client details](docs/screens/5-client-drawer.png)

## What it does

**Clients**
- Active / Prospects / Archived / All tabs, search across name, GSTIN, email, city and unique key, CSV export
- Client form: logo, industry, currency; GSTIN (fills state and PAN for you), PAN, tax treatment; billing and any number of shipping addresses; alias, email/phone with "show on invoice", default payment days, private notes, custom fields
- Side panel with details, contacts, the client's invoices, and an account statement (debit, credit, running balance, CSV)
- Archive or restore; a client with invoices can't be deleted

**Invoices**
- Editor: one form column with its actions (Preview, Cancel, Save) in the page header, which stays pinned at the top while you scroll. **Preview** (or Alt+P) opens the invoice full screen, shows whether it is saved, and can save from there; that same sheet is what prints. On 1920px+ screens a live preview also sits beside the form
- Forms mark unsaved changes and ask before you leave without saving
- Numbering `PREFIX/YY-YY/00001` per financial year (April to March), separate series for proforma (`PI`); numbers can be overridden and are unique
- GST from the place of supply: same state as you gives CGST + SGST, another state gives IGST, outside India is an export with no GST
- Bank details, signature/stamp, and notes under a heading you rename in place (e.g. "Task List"; blank prints "Notes"). Notes print beside the signature and continue full width below it
- Logo and signature uploads: drag and drop or choose a file; images a browser can't display are refused
- Payments with TDS, part-paid / paid / overdue status, collection bar (collected, due, overdue)
- Proforma invoice to invoice conversion, duplicate, cancel (keeps the number), delete to a Deleted tab and restore
- Print or save as PDF from the browser (`/invoices/:id/print`): a US Legal page laid out like the Refrens invoice (Open Sans, purple #6539C0), with every size measured from it

Each invoice stores a snapshot of the client and business details as they were when saved, so later edits to a client don't rewrite old invoices.

## Database

SQLite is a single file (`backend/data/books.db`) with no server to run, which fits a one-person app. Back it up by copying that file.

To move to a hosted Postgres later (Neon, Supabase, Railway and others have free tiers), install a driver (`pip install "psycopg[binary]"`) and set:

```bash
DATABASE_URL=postgresql+psycopg://user:password@host:5432/dbname
```

Tables are created on start-up, and columns added in later versions (listed in `backend/app/db.py`) are added to an existing database automatically. Move to Alembic migrations before making bigger model changes once real data is in a hosted database.

## Connecting your portal

Everything goes through the JSON API under `/api` (interactive docs at `/docs`). Main endpoints:

| Method | Path | Purpose |
|---|---|---|
| GET/PUT | `/api/business` | business profile, bank, logo, signature, prefixes |
| GET/POST | `/api/clients` | list (`status`, `kind`, `q`) / create |
| GET/PUT/DELETE | `/api/clients/{id}` | read / update / delete |
| POST | `/api/clients/{id}/archive`, `/restore` | archive / restore |
| GET | `/api/clients/{id}/statement` | account statement |
| GET/POST | `/api/clients/{id}/contacts` | contacts |
| GET/POST | `/api/invoices` | list (`doc_type`, `status`, `client_id`, `date_from`, `date_to`, `q`, `deleted`) / create |
| GET | `/api/invoices/summary` | invoiced, collected, outstanding, overdue |
| GET | `/api/invoices/next-number` | next number in a series |
| GET/PUT/DELETE | `/api/invoices/{id}` | read / update / move to Deleted |
| POST | `/api/invoices/{id}/payments` | record a payment |
| POST | `/api/invoices/{id}/duplicate`, `/convert`, `/cancel`, `/reopen`, `/restore` | actions |

Set `CORS_ORIGINS` (comma-separated) to allow your portal's origin, and `VITE_API_URL` when the frontend is hosted apart from the API.

**There is no login yet.** Don't expose the API to the internet until authentication is added (an API key or single sign-on with your portal).

## Files to keep private

`backend/seed_data.local.json` is for your real GSTIN and bank account, and `backend/data/` holds the database. Both are in `.gitignore`.

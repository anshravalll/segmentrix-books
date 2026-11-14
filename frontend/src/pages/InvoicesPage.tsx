import {
  ActionIcon,
  Anchor,
  Button,
  Group,
  Menu,
  Select,
  Skeleton,
  Stack,
  Table,
  Tabs,
  Text,
  TextInput,
} from '@mantine/core';
import { DatePickerInput } from '@mantine/dates';
import { useDebouncedValue } from '@mantine/hooks';
import {
  IconCash,
  IconChevronDown,
  IconCopy,
  IconDots,
  IconDownload,
  IconEdit,
  IconFileExport,
  IconPlus,
  IconPrinter,
  IconRestore,
  IconSearch,
  IconTrash,
} from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import { api, type InvoiceFilters, type InvoiceRow, type Summary } from '../api';
import { PageHeader, StatusBadge } from '../components/bits';
import { PaymentModal } from '../components/PaymentModal';
import { useInvoiceActions } from '../components/useInvoiceActions';
import { downloadCsv, fmtDate, isoDate, money } from '../lib/format';

const TABS = [
  { value: 'all', label: 'All invoices' },
  { value: 'outstanding', label: 'Outstanding' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'paid', label: 'Paid' },
  { value: 'proforma', label: 'Proforma' },
  { value: 'deleted', label: 'Deleted' },
];

function filtersFor(tab: string): InvoiceFilters {
  if (tab === 'proforma') return { doc_type: 'proforma' };
  if (tab === 'deleted') return { deleted: true };
  return { doc_type: 'invoice', status: tab };
}

function CollectionBar({ s }: { s: Summary }) {
  const total = s.invoiced || 1;
  const pending = Math.max(s.outstanding - s.overdue, 0);
  const segs = [
    { key: 'Collected', value: s.collected, color: '#2f7d5b' },
    { key: 'Due, not late', value: pending, color: '#104cba' },
    { key: 'Overdue', value: s.overdue, color: '#c2412d' },
  ];
  return (
    <div className="sx-surface" style={{ padding: '18px 20px', marginBottom: 20 }}>
      <Text size="lg" c="night.8" mb={12}>
        {s.outstanding > 0 ? (
          <>
            <Text span fw={600} className="num" inherit>
              {money(s.outstanding)}
            </Text>{' '}
            still to collect across {s.unpaid_count} invoice{s.unpaid_count === 1 ? '' : 's'}
            {s.overdue_count > 0 && (
              <>
                , and{' '}
                <Text span fw={600} c="#b42318" className="num" inherit>
                  {money(s.overdue)}
                </Text>{' '}
                of it is past due
              </>
            )}
            .
          </>
        ) : s.invoiced > 0 ? (
          'Every invoice in this period is paid.'
        ) : (
          'No invoices in this period yet.'
        )}
      </Text>
      <div className="sx-bar" role="img" aria-label="Collected, due and overdue share of invoiced amount">
        {segs.map((g) => (
          <span key={g.key} style={{ width: `${(g.value / total) * 100}%`, background: g.color }} />
        ))}
      </div>
      <Group gap="lg" mt={10}>
        {segs.map((g) => (
          <Text key={g.key} size="sm" c="dimmed" className="num">
            <span className="sx-key" style={{ background: g.color }} />
            {g.key} {money(g.value, 'INR', { decimals: false })}
          </Text>
        ))}
        <Text size="sm" c="dimmed" className="num" ml="auto">
          Invoiced {money(s.invoiced, 'INR', { decimals: false })}
        </Text>
      </Group>
    </div>
  );
}

export function InvoicesPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'all';
  const [search, setSearch] = useState('');
  const [q] = useDebouncedValue(search, 250);
  const [clientId, setClientId] = useState<string | null>(null);
  const [range, setRange] = useState<[Date | null, Date | null]>([null, null]);
  const [paying, setPaying] = useState<InvoiceRow | null>(null);
  const actions = useInvoiceActions();

  const dateFilters = { date_from: isoDate(range[0]), date_to: isoDate(range[1]) };
  const filters: InvoiceFilters = {
    ...filtersFor(tab),
    q,
    client_id: clientId ? Number(clientId) : null,
    ...dateFilters,
  };

  const rows = useQuery({ queryKey: ['invoices', filters], queryFn: () => api.invoices(filters) });
  const summary = useQuery({ queryKey: ['summary', dateFilters], queryFn: () => api.summary(dateFilters) });
  const clients = useQuery({ queryKey: ['clients', 'all', ''], queryFn: () => api.clients() });

  const hasFilters = !!(search || clientId || range[0] || range[1]);
  const data = rows.data ?? [];

  const exportCsv = () =>
    downloadCsv(`invoices-${tab}.csv`, [
      ['Date', 'Number', 'Type', 'Client', 'Amount (pre-tax)', 'Total', 'Received', 'Balance', 'Status', 'Due date'],
      ...data.map((r) => [
        r.issue_date, r.number, r.doc_type, r.client_name, r.subtotal, r.total, r.paid, r.balance, r.status, r.due_date,
      ]),
    ]);

  return (
    <div className="sx-page">
      <PageHeader
        title="Invoices"
        actions={
          <>
            <Button variant="default" leftSection={<IconDownload size={16} />} onClick={exportCsv} disabled={!data.length}>
              Download CSV
            </Button>
            <Button.Group>
              <Button component={Link} to="/invoices/new" leftSection={<IconPlus size={16} />}>
                New invoice
              </Button>
              <Menu position="bottom-end">
                <Menu.Target>
                  <Button px={8} aria-label="More ways to create" style={{ borderLeft: '1px solid rgba(255,255,255,.3)' }}>
                    <IconChevronDown size={16} />
                  </Button>
                </Menu.Target>
                <Menu.Dropdown>
                  <Menu.Item component={Link} to="/invoices/new?type=proforma">
                    New proforma invoice
                  </Menu.Item>
                </Menu.Dropdown>
              </Menu>
            </Button.Group>
          </>
        }
      />

      {summary.data ? <CollectionBar s={summary.data} /> : <Skeleton h={112} mb={20} radius="md" />}

      <div className="sx-surface">
        <Tabs value={tab} onChange={(v) => setParams(v === 'all' ? {} : { tab: v! })} px="md" pt={6}>
          <Tabs.List style={{ flexWrap: 'nowrap', overflowX: 'auto' }}>
            {TABS.map((t) => (
              <Tabs.Tab key={t.value} value={t.value}>
                {t.label}
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </Tabs>

        <Group p="md" gap="sm" wrap="wrap">
          <TextInput
            placeholder="Search number, PO or client"
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(e) => setSearch(e.currentTarget.value)}
            w={{ base: '100%', sm: 260 }}
            aria-label="Search invoices"
          />
          <Select
            placeholder="All clients"
            data={(clients.data ?? []).map((c) => ({ value: String(c.id), label: c.name }))}
            value={clientId}
            onChange={setClientId}
            searchable
            clearable
            allowDeselect
            w={{ base: '100%', sm: 240 }}
            aria-label="Filter by client"
          />
          <DatePickerInput
            type="range"
            placeholder="Any date"
            value={range}
            onChange={setRange}
            valueFormat="MMM DD, YYYY"
            clearable
            w={{ base: '100%', sm: 260 }}
            aria-label="Filter by date"
          />
          {hasFilters && (
            <Button
              variant="subtle"
              color="gray"
              onClick={() => {
                setSearch('');
                setClientId(null);
                setRange([null, null]);
              }}
            >
              Clear filters
            </Button>
          )}
          <Text size="sm" c="dimmed" ml="auto">
            {rows.isSuccess && `${data.length} ${data.length === 1 ? 'document' : 'documents'}`}
          </Text>
        </Group>

        <Stack gap={0} hiddenFrom="sm">
          {rows.isLoading && Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} h={64} m="md" mb={0} />)}
          {data.map((r) => (
            <InvoiceCard key={r.id} r={r} onPay={setPaying} actions={actions} />
          ))}
        </Stack>

        <Table.ScrollContainer minWidth={620} visibleFrom="sm">
          <Table className="sx-table" verticalSpacing="sm" horizontalSpacing="md" highlightOnHover={false}>
            <Table.Thead>
              <Table.Tr>
                <Table.Th visibleFrom="lg">Date</Table.Th>
                <Table.Th>Number</Table.Th>
                <Table.Th>Billed to</Table.Th>
                <Table.Th className="right" visibleFrom="md">Total</Table.Th>
                <Table.Th className="right">Balance due</Table.Th>
                <Table.Th>Status</Table.Th>
                <Table.Th visibleFrom="lg">Due date</Table.Th>
                <Table.Th w={48} />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {rows.isLoading &&
                Array.from({ length: 5 }).map((_, i) => (
                  <Table.Tr key={i}>
                    <Table.Td colSpan={8}>
                      <Skeleton h={18} />
                    </Table.Td>
                  </Table.Tr>
                ))}
              {data.map((r) => (
                <Table.Tr key={r.id} onClick={() => navigate(`/invoices/${r.id}`)}>
                  <Table.Td className="num" visibleFrom="lg">{fmtDate(r.issue_date)}</Table.Td>
                  <Table.Td style={{ whiteSpace: 'nowrap' }}>
                    <Anchor component={Link} to={`/invoices/${r.id}`} fw={500} onClick={(e) => e.stopPropagation()}>
                      {r.number}
                    </Anchor>
                  </Table.Td>
                  <Table.Td maw={{ base: 180, xl: 260 }}>
                    <Text truncate size="sm">
                      {r.client_name}
                    </Text>
                  </Table.Td>
                  <Table.Td className="right num" fw={500} visibleFrom="md">
                    {money(r.total, r.currency)}
                  </Table.Td>
                  <Table.Td className="right num" c={r.balance > 0 ? undefined : 'dimmed'}>
                    {r.doc_type === 'invoice' ? money(r.balance, r.currency) : '-'}
                  </Table.Td>
                  <Table.Td miw={112}>
                    <StatusBadge status={r.status} />
                  </Table.Td>
                  <Table.Td className="num" c="dimmed" visibleFrom="lg">
                    {fmtDate(r.due_date)}
                  </Table.Td>
                  <Table.Td onClick={(e) => e.stopPropagation()}>
                    <RowMenu r={r} onPay={setPaying} actions={actions} />
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>

        {rows.isSuccess && data.length === 0 && (
          <Stack align="center" gap={8} py={56} px="md">
            <Text fw={500}>
              {hasFilters
                ? 'No documents match these filters.'
                : tab === 'deleted'
                  ? 'Nothing has been deleted.'
                  : tab === 'proforma'
                    ? 'No proforma invoices yet.'
                    : tab === 'all'
                      ? 'No invoices yet.'
                      : 'Nothing here right now.'}
            </Text>
            {tab === 'all' && !hasFilters && (
              <Button component={Link} to="/invoices/new" variant="light" mt={4}>
                Create your first invoice
              </Button>
            )}
          </Stack>
        )}
      </div>

      <PaymentModal invoice={paying} onClose={() => setPaying(null)} />
    </div>
  );
}

type Actions = ReturnType<typeof useInvoiceActions>;

function RowMenu({ r, onPay, actions }: { r: InvoiceRow; onPay: (r: InvoiceRow) => void; actions: Actions }) {
  const navigate = useNavigate();
  const setPaying = onPay;
  return (
    <Menu position="bottom-end" withinPortal>
      <Menu.Target>
        <ActionIcon variant="subtle" color="gray" aria-label={`Actions for ${r.number}`}>
          <IconDots size={18} />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        {r.deleted ? (
          <>
            <Menu.Item leftSection={<IconRestore size={16} />} onClick={() => actions.restore(r)}>
              Restore
            </Menu.Item>
            <Menu.Item color="red" leftSection={<IconTrash size={16} />} onClick={() => actions.purge(r)}>
              Delete permanently
            </Menu.Item>
          </>
        ) : (
          <>
            {r.doc_type === 'invoice' && r.balance > 0 && (
              <Menu.Item leftSection={<IconCash size={16} />} onClick={() => setPaying(r)}>
                Record payment
              </Menu.Item>
            )}
            {r.doc_type === 'proforma' && r.status === 'open' && (
              <Menu.Item leftSection={<IconFileExport size={16} />} onClick={() => actions.convert(r)}>
                Convert to invoice
              </Menu.Item>
            )}
            <Menu.Item leftSection={<IconEdit size={16} />} onClick={() => navigate(`/invoices/${r.id}/edit`)}>
              Edit
            </Menu.Item>
            <Menu.Item
              leftSection={<IconPrinter size={16} />}
              component="a"
              href={`/invoices/${r.id}/print`}
              target="_blank"
            >
              Print or save PDF
            </Menu.Item>
            <Menu.Item leftSection={<IconCopy size={16} />} onClick={() => actions.duplicate(r)}>
              Duplicate
            </Menu.Item>
            <Menu.Divider />
            <Menu.Item color="red" leftSection={<IconTrash size={16} />} onClick={() => actions.remove(r)}>
              Delete
            </Menu.Item>
          </>
        )}
      </Menu.Dropdown>
    </Menu>
  );
}

/** Phones: one card per document instead of a wide table. */
function InvoiceCard({ r, onPay, actions }: { r: InvoiceRow; onPay: (r: InvoiceRow) => void; actions: Actions }) {
  const navigate = useNavigate();
  return (
    <div className="sx-row-card" onClick={() => navigate(`/invoices/${r.id}`)}>
      <Group justify="space-between" wrap="nowrap" gap="xs" align="flex-start">
        <div style={{ minWidth: 0 }}>
          <Anchor component={Link} to={`/invoices/${r.id}`} fw={600} onClick={(e) => e.stopPropagation()}>
            {r.number}
          </Anchor>
          <Text size="sm" truncate>
            {r.client_name}
          </Text>
        </div>
        <Group gap={4} wrap="nowrap" onClick={(e) => e.stopPropagation()}>
          <StatusBadge status={r.status} />
          <RowMenu r={r} onPay={onPay} actions={actions} />
        </Group>
      </Group>
      <Group justify="space-between" mt={8} wrap="nowrap" gap="xs">
        <Text size="xs" c="dimmed" className="num" style={{ minWidth: 0 }}>
          {fmtDate(r.issue_date)}
          {r.due_date && ` · due ${fmtDate(r.due_date)}`}
        </Text>
        <div style={{ textAlign: 'right', flex: 'none' }}>
          <Text size="sm" fw={600} className="num">
            {money(r.total, r.currency)}
          </Text>
          {r.doc_type === 'invoice' && r.balance > 0 && r.balance !== r.total && (
            <Text size="xs" c="dimmed" className="num">
              {money(r.balance, r.currency)} due
            </Text>
          )}
        </div>
      </Group>
    </div>
  );
}

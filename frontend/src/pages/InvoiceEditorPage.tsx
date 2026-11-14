import {
  ActionIcon,
  Anchor,
  Autocomplete,
  Badge,
  Button,
  Checkbox,
  Divider,
  Group,
  Loader,
  Modal,
  NumberInput,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title,
  Tooltip,
} from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { useForm } from '@mantine/form';
import { useDisclosure, useHotkeys, useMediaQuery } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import { IconArrowLeft, IconDeviceFloppy, IconEye, IconPencil, IconPlus, IconTrash } from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { api, type Client, type ClientInput, type DocType, type InvoiceInput } from '../api';
import { FormHeader } from '../components/FormHeader';
import { type DocView } from '../components/InvoiceDocument';
import { SheetPreview } from '../components/SheetPreview';
import { useUnsavedGuard } from '../hooks/useUnsavedGuard';
import { fiscalYear, isoDate, money } from '../lib/format';
import { computeTotals, supplyType } from '../lib/gst';
import {
  COUNTRIES,
  CURRENCIES,
  GST_RATES,
  OTHER_COUNTRY,
  placeOfSupplyOptions,
  stateName,
  stateOptions,
  UNITS,
} from '../lib/states';
import { emptyClient } from './ClientFormPage';

interface ItemForm {
  key: string;
  name: string;
  description: string;
  hsn_sac: string;
  quantity: number | string;
  unit: string;
  rate: number | string;
  gst_rate: string;
}

interface EditorForm {
  doc_type: DocType;
  number: string;
  client_id: string | null;
  issue_date: Date | null;
  due_date: Date | null;
  po_number: string;
  po_date: Date | null;
  currency: string;
  place_of_supply: string;
  notes_title: string;
  notes: string;
  show_bank_details: boolean;
  items: ItemForm[];
}

let keySeq = 0;
const newItem = (): ItemForm => ({
  key: `i${keySeq++}`,
  name: '',
  description: '',
  hsn_sac: '998314',
  quantity: 1,
  unit: 'HRS',
  rate: '',
  gst_rate: '18',
});

const placeFor = (c?: Pick<Client, 'country' | 'state_code'>) =>
  !c ? '' : (c.country || 'India') !== 'India' ? OTHER_COUNTRY : c.state_code;

function QuickClientModal({
  opened,
  onClose,
  onCreated,
}: {
  opened: boolean;
  onClose: () => void;
  onCreated: (c: Client) => void;
}) {
  const form = useForm<ClientInput>({
    initialValues: emptyClient(),
    validate: { name: (v) => (v.trim() ? null : "Enter the client's business name") },
  });
  const save = useMutation({
    mutationFn: (v: ClientInput) => api.createClient({ ...v, state: stateName(v.state_code) }),
    onSuccess: (c) => {
      notifications.show({ color: 'green', message: `${c.name} added` });
      form.reset();
      onCreated(c);
    },
    onError: (e: Error) => notifications.show({ color: 'red', title: 'Client not added', message: e.message }),
  });
  return (
    <Modal opened={opened} onClose={onClose} title={<Text fw={600}>Add a client</Text>} size="lg">
      <form onSubmit={form.onSubmit((v) => save.mutate(v))}>
        <Stack gap="sm">
          <TextInput label="Business name" withAsterisk data-autofocus {...form.getInputProps('name')} />
          <SimpleGrid cols={{ base: 1, sm: 2 }}>
            <TextInput label="GSTIN" {...form.getInputProps('gstin')} />
            <Select label="Country" data={COUNTRIES} searchable {...form.getInputProps('country')} />
            {form.values.country === 'India' && (
              <Select label="State" data={stateOptions} searchable {...form.getInputProps('state_code')} />
            )}
            <TextInput label="City" {...form.getInputProps('city')} />
          </SimpleGrid>
          <Textarea label="Street address" autosize minRows={2} {...form.getInputProps('street')} />
          <Text size="xs" c="dimmed">
            You can fill in PAN, contacts and shipping details later from the client’s page.
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={save.isPending}>
              Add client
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}

export function InvoiceEditorPage() {
  const { id } = useParams();
  const editing = id ? Number(id) : null;
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [numberTouched, setNumberTouched] = useState(false);
  const [quickClient, setQuickClient] = useState(false);
  // The form takes the page; the invoice opens full screen with Preview (Alt+P). Screens wide
  // enough to show both at a readable size (1920px+) also keep a live preview beside the form.
  const [previewOpen, preview] = useDisclosure(false);
  const docked = useMediaQuery('(min-width: 1920px)');
  useHotkeys([['alt+P', preview.toggle]], []);

  const business = useQuery({ queryKey: ['business'], queryFn: api.business });
  const clients = useQuery({ queryKey: ['clients', 'active', ''], queryFn: () => api.clients({ status: 'active' }) });
  const existing = useQuery({
    queryKey: ['invoice', editing],
    queryFn: () => api.invoice(editing!),
    enabled: !!editing,
  });

  const form = useForm<EditorForm>({
    initialValues: {
      doc_type: search.get('type') === 'proforma' ? 'proforma' : 'invoice',
      number: '',
      client_id: search.get('client'),
      issue_date: new Date(),
      due_date: null,
      po_number: '',
      po_date: null,
      currency: 'INR',
      place_of_supply: '',
      notes_title: '',
      notes: '',
      show_bank_details: true,
      items: [newItem()],
    },
    validate: {
      client_id: (v) => (v ? null : 'Choose who this invoice is for'),
      issue_date: (v) => (v ? null : 'Choose the invoice date'),
      place_of_supply: (v) => (v ? null : 'Choose the place of supply, it decides CGST/SGST or IGST'),
      items: {
        name: (v) => (v.trim() ? null : 'Name this line'),
        rate: (v) => (v === '' || Number(v) < 0 ? 'Enter a rate' : null),
      },
    },
  });
  const v = form.values;

  // Load an existing invoice into the form.
  useEffect(() => {
    const inv = existing.data;
    if (!inv) return;
    form.setValues({
      doc_type: inv.doc_type,
      number: inv.number,
      client_id: String(inv.client_id),
      issue_date: dayjs(inv.issue_date).toDate(),
      due_date: inv.due_date ? dayjs(inv.due_date).toDate() : null,
      po_number: inv.po_number,
      po_date: inv.po_date ? dayjs(inv.po_date).toDate() : null,
      currency: inv.currency,
      place_of_supply: inv.place_of_supply,
      notes_title: inv.notes_title,
      notes: inv.notes,
      show_bank_details: inv.show_bank_details,
      items: inv.items.map((it) => ({
        key: `i${keySeq++}`,
        name: it.name,
        description: it.description,
        hsn_sac: it.hsn_sac,
        quantity: it.quantity,
        unit: it.unit,
        rate: it.rate,
        gst_rate: String(it.gst_rate),
      })),
    });
    setNumberTouched(true);
    form.resetDirty();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing.data]);

  // Defaults from the business profile for a new document.
  useEffect(() => {
    const b = business.data;
    if (!b || editing) return;
    form.setFieldValue('notes', b.default_notes);
    form.resetDirty(); // business defaults aren't changes the user made
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business.data]);

  const issueIso = isoDate(v.issue_date) ?? isoDate(new Date())!;
  const nextNo = useQuery({
    queryKey: ['next-number', v.doc_type, fiscalYear(issueIso)],
    queryFn: () => api.nextNumber(v.doc_type, issueIso),
    enabled: !editing,
  });
  const suggested = nextNo.data?.number ?? '';
  const displayNumber = numberTouched ? v.number : suggested;

  const client = clients.data?.find((c) => String(c.id) === v.client_id);
  const clientForDoc = client ?? (existing.data && String(existing.data.client_id) === v.client_id ? existing.data.client_snapshot : undefined);

  const applyClient = (c: Client | undefined) => {
    if (!c) return;
    form.setFieldValue('place_of_supply', placeFor(c));
    form.setFieldValue('currency', c.currency || 'INR');
    const days = c.default_due_days ?? business.data?.default_due_days;
    if (days != null && v.issue_date) form.setFieldValue('due_date', dayjs(v.issue_date).add(days, 'day').toDate());
  };

  // A client chosen via ?client= on first load.
  useEffect(() => {
    if (!editing && client && !v.place_of_supply) applyClient(client);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client?.id]);

  const kind = supplyType(business.data?.state_code ?? '', v.place_of_supply);
  const totals = useMemo(() => computeTotals(v.items, kind), [v.items, kind]);

  const doc: DocView = {
    doc_type: v.doc_type,
    number: displayNumber,
    issue_date: isoDate(v.issue_date),
    due_date: isoDate(v.due_date),
    po_number: v.po_number,
    po_date: isoDate(v.po_date),
    currency: v.currency,
    business: business.data ?? {},
    client: clientForDoc ?? {},
    place_of_supply: v.place_of_supply,
    supply_type: kind,
    items: v.items.map((it, i) => ({
      ...it,
      quantity: Number(it.quantity || 0),
      rate: Number(it.rate || 0),
      gst_rate: Number(it.gst_rate),
      ...totals.lines[i],
    })),
    subtotal: totals.subtotal,
    cgst: totals.cgst,
    sgst: totals.sgst,
    igst: totals.igst,
    total: totals.total,
    notes_title: v.notes_title,
    notes: v.notes,
    show_bank_details: v.show_bank_details,
  };

  const dirty = form.isDirty();
  const allowLeave = useUnsavedGuard(dirty);
  const notesHeading = useRef<HTMLInputElement>(null);

  const save = useMutation({
    mutationFn: (f: EditorForm) => {
      const body: InvoiceInput = {
        doc_type: f.doc_type,
        number: numberTouched && f.number.trim() ? f.number.trim() : null,
        client_id: Number(f.client_id),
        issue_date: isoDate(f.issue_date)!,
        due_date: isoDate(f.due_date),
        po_number: f.po_number,
        po_date: isoDate(f.po_date),
        currency: f.currency,
        place_of_supply: f.place_of_supply,
        notes_title: f.notes_title.trim(),
        notes: f.notes,
        show_bank_details: f.show_bank_details,
        items: f.items.map((it) => ({
          name: it.name.trim(),
          description: it.description,
          hsn_sac: it.hsn_sac,
          quantity: Number(it.quantity || 0),
          unit: it.unit,
          rate: Number(it.rate || 0),
          gst_rate: Number(it.gst_rate),
        })),
      };
      return editing ? api.updateInvoice(editing, body) : api.createInvoice(body);
    },
    onSuccess: (inv) => {
      qc.invalidateQueries();
      notifications.show({ color: 'green', message: `${inv.number} saved` });
      allowLeave();
      navigate(`/invoices/${inv.id}`);
    },
    onError: (e: Error) => notifications.show({ color: 'red', title: 'Not saved', message: e.message }),
  });

  if (editing && existing.isLoading) {
    return (
      <Group justify="center" py={80}>
        <Loader />
      </Group>
    );
  }

  const docLabel = v.doc_type === 'proforma' ? 'proforma invoice' : 'invoice';
  const backTo = editing ? `/invoices/${editing}` : '/invoices';
  const unsaved = !editing || dirty;
  // Saving can start from the header or the preview. If a field needs fixing, close the preview
  // so the highlighted field is visible.
  const submit = form.onSubmit(
    (f) => save.mutate(f),
    () => {
      preview.close();
      notifications.show({ color: 'red', message: 'Fix the highlighted fields, then save.' });
    },
  );

  return (
    <div className="sx-page">
      <FormHeader
        title={editing ? `Edit ${existing.data?.number}` : `New ${docLabel}`}
        backTo={backTo}
        dirty={dirty}
        actions={
          <>
            <Button variant="light" leftSection={<IconEye size={16} />} onClick={preview.open} title="Preview (Alt+P)" visibleFrom="sm">
              Preview
            </Button>
            <ActionIcon variant="light" size="lg" onClick={preview.open} aria-label="Preview" hiddenFrom="sm">
              <IconEye size={18} />
            </ActionIcon>
            <Button variant="default" component={Link} to={backTo} visibleFrom="sm">
              Cancel
            </Button>
            <Button type="submit" form="invoice-form" loading={save.isPending}>
              Save<span className="sx-hide-xs">&nbsp;{docLabel}</span>
            </Button>
          </>
        }
      />

      <form id="invoice-form" onSubmit={submit}>
        <div className="sx-editor" data-docked={docked || undefined}>
          <div className="sx-editor-form">
            <Stack gap="lg">
              <section className="sx-surface" style={{ padding: 20 }}>
                <Title order={2} mb="md">Billed to</Title>
                <Select
                  label="Client"
                  withAsterisk
                  placeholder="Search your clients"
                  data={(clients.data ?? []).map((c) => ({ value: String(c.id), label: c.name }))}
                  searchable
                  nothingFoundMessage="No client by that name"
                  {...form.getInputProps('client_id')}
                  onChange={(val) => {
                    form.setFieldValue('client_id', val);
                    applyClient(clients.data?.find((c) => String(c.id) === val));
                  }}
                />
                <Anchor component="button" type="button" size="sm" mt={6} onClick={() => setQuickClient(true)}>
                  Add a new client
                </Anchor>
                <SimpleGrid cols={{ base: 1, xs: 2 }} mt="md">
                  <Select
                    label="Place of supply"
                    withAsterisk
                    data={placeOfSupplyOptions}
                    searchable
                    {...form.getInputProps('place_of_supply')}
                  />
                  <Select label="Currency" data={CURRENCIES} {...form.getInputProps('currency')} />
                </SimpleGrid>
                {v.place_of_supply && (
                  <Text size="xs" c="dimmed" mt={6}>
                    {kind === 'intra'
                      ? 'Same state as your business, so GST is split into CGST and SGST.'
                      : kind === 'inter'
                        ? 'Different state from your business, so IGST applies.'
                        : 'Export of services: no GST is charged.'}
                  </Text>
                )}
              </section>

              <section className="sx-surface" style={{ padding: 20 }}>
                <Title order={2} mb="md">Details</Title>
                {!editing && (
                  <SegmentedControl
                    mb="md"
                    fullWidth
                    value={v.doc_type}
                    onChange={(t) => form.setFieldValue('doc_type', t as DocType)}
                    data={[
                      { value: 'invoice', label: 'Invoice' },
                      { value: 'proforma', label: 'Proforma invoice' },
                    ]}
                    aria-label="Document type"
                  />
                )}
                <SimpleGrid cols={{ base: 1, xs: 2 }}>
                  <TextInput
                    label={v.doc_type === 'proforma' ? 'Proforma number' : 'Invoice number'}
                    value={displayNumber}
                    onChange={(e) => {
                      setNumberTouched(true);
                      form.setFieldValue('number', e.currentTarget.value);
                    }}
                  />
                  <DateInput label="Invoice date" withAsterisk valueFormat="MMM DD, YYYY" {...form.getInputProps('issue_date')} />
                  <DateInput label="Due date" valueFormat="MMM DD, YYYY" clearable {...form.getInputProps('due_date')} />
                  <div />
                  <TextInput label="PO number" {...form.getInputProps('po_number')} />
                  <DateInput label="PO date" valueFormat="MMM DD, YYYY" clearable {...form.getInputProps('po_date')} />
                </SimpleGrid>
              </section>

              <section className="sx-surface" style={{ padding: 20 }}>
                <Group justify="space-between" mb="md">
                  <Title order={2}>Items</Title>
                  <Text size="sm" c="dimmed">
                    Total{' '}
                    <Text span fw={600} size="md" c="night.8" className="num">
                      {money(totals.total, v.currency)}
                    </Text>
                  </Text>
                </Group>
                <Stack gap="sm">
                  {v.items.map((it, i) => (
                    <div key={it.key} className="sx-item-card">
                      <Group gap="xs" align="flex-start" wrap="nowrap">
                        <Text size="sm" c="dimmed" mt={31} w={18}>
                          {i + 1}.
                        </Text>
                        <TextInput
                          style={{ flex: 1 }}
                          label="Item name"
                          withAsterisk
                          placeholder="Item or service"
                          {...form.getInputProps(`items.${i}.name`)}
                        />
                        <ActionIcon
                          variant="subtle"
                          color="gray"
                          mt={27}
                          disabled={v.items.length === 1}
                          onClick={() => form.removeListItem('items', i)}
                          aria-label={`Remove item ${i + 1}`}
                        >
                          <IconTrash size={16} />
                        </ActionIcon>
                      </Group>
                      <Textarea
                        mt={8}
                        ml={26}
                        mr={34}
                        autosize
                        minRows={1}
                        placeholder="Description (optional)"
                        aria-label={`Item ${i + 1} description`}
                        {...form.getInputProps(`items.${i}.description`)}
                      />
                      <SimpleGrid cols={{ base: 2, sm: 5 }} spacing="xs" mt={8} ml={26}>
                        <TextInput label="HSN/SAC" size="xs" {...form.getInputProps(`items.${i}.hsn_sac`)} />
                        <NumberInput label="Qty" size="xs" min={0} decimalScale={3} hideControls {...form.getInputProps(`items.${i}.quantity`)} />
                        <Autocomplete label="Unit" size="xs" data={UNITS} {...form.getInputProps(`items.${i}.unit`)} />
                        <NumberInput label="Rate" withAsterisk size="xs" min={0} decimalScale={2} thousandSeparator="," hideControls {...form.getInputProps(`items.${i}.rate`)} />
                        <Select label="GST %" size="xs" data={GST_RATES} disabled={kind === 'export'} {...form.getInputProps(`items.${i}.gst_rate`)} />
                      </SimpleGrid>
                      <Text size="xs" c="dimmed" ta="right" mt={6} className="num">
                        {money(totals.lines[i]?.amount ?? 0, v.currency)}
                        {kind !== 'export' && ` + GST ${money(totals.lines[i]?.tax ?? 0, v.currency)}`}
                      </Text>
                    </div>
                  ))}
                </Stack>
                <Button
                  variant="light"
                  leftSection={<IconPlus size={16} />}
                  mt="sm"
                  onClick={() => form.insertListItem('items', { ...newItem(), unit: v.items.at(-1)?.unit ?? 'HRS', gst_rate: v.items.at(-1)?.gst_rate ?? '18' })}
                >
                  Add line
                </Button>
              </section>

              {/* One block: the heading is the field itself (click it or the pencil to rename), the note below. */}
              <section className="sx-surface" style={{ padding: 20 }} aria-label="Notes">
                <Group gap={6} wrap="nowrap" align="center">
                  <TextInput
                    ref={notesHeading}
                    variant="unstyled"
                    className="sx-notes-heading"
                    placeholder="Notes"
                    aria-label="Notes heading"
                    maxLength={60}
                    style={{ flex: 1 }}
                    {...form.getInputProps('notes_title')}
                  />
                  <Tooltip label="Rename this heading" withArrow>
                    <ActionIcon variant="subtle" color="gray" onClick={() => notesHeading.current?.focus()} aria-label="Rename notes heading">
                      <IconPencil size={16} />
                    </ActionIcon>
                  </Tooltip>
                </Group>
                <Text size="xs" c="dimmed" mb="sm">
                  This heading prints above your notes. Rename it to anything, e.g. “Task List”.
                </Text>
                <Textarea
                  aria-label="Notes"
                  placeholder="Write anything to print on the invoice: a task list, hours worked, delivery details…"
                  autosize
                  minRows={3}
                  {...form.getInputProps('notes')}
                />
                <Text size="xs" c="dimmed" mt={6}>
                  Prints beside the signature; long notes continue across the full width below it.
                </Text>
                <Divider my="md" />
                <Checkbox
                  label="Show bank details on this invoice"
                  {...form.getInputProps('show_bank_details', { type: 'checkbox' })}
                />
                {business.data && !business.data.bank_account_number && (
                  <Text size="xs" c="dimmed" mt={6}>
                    Add your bank account in <Anchor component={Link} to="/settings" size="xs">business settings</Anchor> to
                    print it here.
                  </Text>
                )}
              </section>
            </Stack>
          </div>

          {docked && (
            <div className="sx-desk" aria-label="Live preview">
              <SheetPreview doc={doc} />
            </div>
          )}
        </div>
      </form>

      <Modal
        opened={previewOpen}
        onClose={preview.close}
        fullScreen
        padding={0}
        withCloseButton={false}
        transitionProps={{ transition: 'fade', duration: 150 }}
        aria-label="Invoice preview"
      >
        <div className="sx-preview-bar">
          <div style={{ minWidth: 0 }}>
            <Group gap="xs" wrap="nowrap">
              <Text fw={600} c="night.8" truncate>
                {displayNumber || `New ${docLabel}`}
              </Text>
              <Badge color={unsaved ? 'orange' : 'green'} variant="light" radius="sm" tt="none" style={{ flex: 'none' }}>
                {unsaved ? 'Not saved yet' : 'Saved'}
              </Badge>
            </Group>
            <Text size="xs" c="dimmed" visibleFrom="sm">
              {unsaved ? 'This is how it will look once you save. Esc closes the preview.' : 'Esc closes the preview.'}
            </Text>
          </div>
          <Group gap="sm" wrap="nowrap" style={{ flex: 'none' }}>
            <Button variant="default" onClick={preview.close} leftSection={<IconArrowLeft size={16} />} data-autofocus>
              <span className="sx-hide-xs">Back to editing</span>
              <span className="sx-show-xs">Edit</span>
            </Button>
            {unsaved && (
              <Button onClick={() => submit()} loading={save.isPending} leftSection={<IconDeviceFloppy size={16} />}>
                Save
              </Button>
            )}
          </Group>
        </div>
        <div className="sx-preview-body">
          <SheetPreview doc={doc} />
        </div>
      </Modal>

      <QuickClientModal
        opened={quickClient}
        onClose={() => setQuickClient(false)}
        onCreated={async (c) => {
          setQuickClient(false);
          await qc.invalidateQueries({ queryKey: ['clients'] });
          form.setFieldValue('client_id', String(c.id));
          applyClient(c);
        }}
      />
    </div>
  );
}

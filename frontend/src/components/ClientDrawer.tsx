import {
  ActionIcon,
  Anchor,
  Badge,
  Button,
  Checkbox,
  CopyButton,
  Drawer,
  Group,
  Loader,
  Modal,
  SimpleGrid,
  Stack,
  Table,
  Tabs,
  Text,
  TextInput,
  Title,
  Tooltip,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import { IconCheck, IconCopy, IconDownload, IconEdit, IconPlus, IconTrash } from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { api, type Client, type Contact } from '../api';
import { TAX_TREATMENTS } from '../pages/ClientFormPage';
import { downloadCsv, fmtDate, money } from '../lib/format';
import { stateName } from '../lib/states';
import { ClientAvatar, StatusBadge } from './bits';

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <Text size="xs" c="dimmed">{label}</Text>
      <Text size="sm" style={{ whiteSpace: 'pre-line' }}>{children || '-'}</Text>
    </div>
  );
}

function Details({ c }: { c: Client }) {
  const region = [c.city, c.state || stateName(c.state_code)].filter(Boolean).join(', ');
  const address = [c.street, [region, c.country].filter(Boolean).join(', ') + (c.pincode ? ` - ${c.pincode}` : '')]
    .filter(Boolean)
    .join('\n');
  return (
    <Stack gap="lg">
      <SimpleGrid cols={3}>
        <Field label="Total invoiced"><span className="num">{money(c.total_invoiced, c.currency)}</span></Field>
        <Field label="Outstanding"><span className="num">{money(c.outstanding, c.currency)}</span></Field>
        <Field label="Invoices">{String(c.invoice_count)}</Field>
      </SimpleGrid>
      <div className="sx-surface" style={{ padding: 16 }}>
        <Stack gap="md">
          <Field label="Billing address">{address}</Field>
          <SimpleGrid cols={{ base: 1, xs: 3 }}>
            <div>
              <Text size="xs" c="dimmed">Unique key</Text>
              <Group gap={4}>
                <Text size="sm" className="num">{c.unique_key}</Text>
                <CopyButton value={c.unique_key}>
                  {({ copied, copy }) => (
                    <Tooltip label={copied ? 'Copied' : 'Copy'}>
                      <ActionIcon size="sm" variant="subtle" color={copied ? 'green' : 'gray'} onClick={copy} aria-label="Copy unique key">
                        {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
                      </ActionIcon>
                    </Tooltip>
                  )}
                </CopyButton>
              </Group>
            </div>
            <Field label="Alias">{c.alias}</Field>
            <Field label="Created on">{fmtDate(c.created_at)}</Field>
          </SimpleGrid>
        </Stack>
      </div>
      <div className="sx-surface" style={{ padding: 16 }}>
        <Title order={3} mb="sm">Tax</Title>
        <SimpleGrid cols={{ base: 1, xs: 2 }}>
          <Field label="GSTIN">{c.gstin}</Field>
          <Field label="PAN">{c.pan}</Field>
          <Field label="Tax treatment">{TAX_TREATMENTS.find((t) => t.value === c.tax_treatment)?.label ?? c.tax_treatment}</Field>
          <Field label="Client type">{c.entity_type === 'company' ? 'Company' : 'Individual'}</Field>
        </SimpleGrid>
      </div>
      <div className="sx-surface" style={{ padding: 16 }}>
        <Title order={3} mb="sm">Contact and billing</Title>
        <SimpleGrid cols={{ base: 1, xs: 2 }}>
          <Field label="Email">{c.email}</Field>
          <Field label="Phone">{c.phone}</Field>
          <Field label="Industry">{c.industry}</Field>
          <Field label="Currency">{c.currency}</Field>
          <Field label="Payment due in">{c.default_due_days != null ? `${c.default_due_days} days` : ''}</Field>
        </SimpleGrid>
      </div>
      {c.shipping_addresses.length > 0 && (
        <div className="sx-surface" style={{ padding: 16 }}>
          <Title order={3} mb="sm">Shipping addresses</Title>
          <Stack gap="sm">
            {c.shipping_addresses.map((a, i) => (
              <Text key={i} size="sm" style={{ whiteSpace: 'pre-line' }}>
                {[a.name, a.street, [a.city, stateName(a.state_code), a.country].filter(Boolean).join(', ') + (a.pincode ? ` - ${a.pincode}` : '')]
                  .filter(Boolean)
                  .join('\n')}
              </Text>
            ))}
          </Stack>
        </div>
      )}
      {(c.custom_fields.length > 0 || c.notes) && (
        <div className="sx-surface" style={{ padding: 16 }}>
          <SimpleGrid cols={{ base: 1, xs: 2 }}>
            {c.custom_fields.map((f, i) => (
              <Field key={i} label={f.label}>{f.value}</Field>
            ))}
          </SimpleGrid>
          {c.notes && <Field label="Private notes">{c.notes}</Field>}
        </div>
      )}
    </Stack>
  );
}

const blankContact: Contact = { name: '', designation: '', email: '', phone: '', is_primary: false };

function Contacts({ clientId }: { clientId: number }) {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ['contacts', clientId], queryFn: () => api.contacts(clientId) });
  const [editing, setEditing] = useState<Contact | null>(null);
  const form = useForm<Contact>({
    initialValues: blankContact,
    validate: { name: (v) => (v.trim() ? null : 'Enter a name') },
  });
  const save = useMutation({
    mutationFn: (v: Contact) => (v.id ? api.updateContact(v.id, v) : api.createContact(clientId, v)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['contacts', clientId] });
      notifications.show({ color: 'green', message: 'Contact saved' });
      setEditing(null);
    },
    onError: (e: Error) => notifications.show({ color: 'red', message: e.message }),
  });
  const open = (c: Contact) => {
    form.setValues(c);
    setEditing(c);
  };

  return (
    <Stack gap="sm">
      <Group justify="space-between">
        <Text size="sm" c="dimmed">People you deal with at this client.</Text>
        <Button size="xs" variant="light" leftSection={<IconPlus size={14} />} onClick={() => open(blankContact)}>
          Add contact
        </Button>
      </Group>
      {list.isLoading && <Loader size="sm" />}
      {list.data?.length === 0 && (
        <Text size="sm" py="lg" ta="center" c="dimmed">No contacts yet.</Text>
      )}
      {list.data?.map((c) => (
        <Group key={c.id} justify="space-between" className="sx-surface" p="sm" wrap="nowrap">
          <div>
            <Group gap={6}>
              <Text size="sm" fw={500}>{c.name}</Text>
              {c.is_primary && <Badge size="xs" variant="light" tt="none">Primary</Badge>}
            </Group>
            <Text size="xs" c="dimmed">{[c.designation, c.email, c.phone].filter(Boolean).join(', ')}</Text>
          </div>
          <Group gap={4} wrap="nowrap">
            <ActionIcon variant="subtle" color="gray" onClick={() => open(c)} aria-label={`Edit ${c.name}`}>
              <IconEdit size={16} />
            </ActionIcon>
            <ActionIcon
              variant="subtle"
              color="gray"
              aria-label={`Remove ${c.name}`}
              onClick={async () => {
                await api.deleteContact(c.id!);
                qc.invalidateQueries({ queryKey: ['contacts', clientId] });
              }}
            >
              <IconTrash size={16} />
            </ActionIcon>
          </Group>
        </Group>
      ))}
      <Modal opened={!!editing} onClose={() => setEditing(null)} title={<Text fw={600}>{editing?.id ? 'Edit contact' : 'Add contact'}</Text>}>
        <form onSubmit={form.onSubmit((v) => save.mutate(v))}>
          <Stack gap="sm">
            <TextInput label="Name" withAsterisk data-autofocus {...form.getInputProps('name')} />
            <TextInput label="Designation" {...form.getInputProps('designation')} />
            <TextInput label="Email" {...form.getInputProps('email')} />
            <TextInput label="Phone" {...form.getInputProps('phone')} />
            <Checkbox label="Primary contact" {...form.getInputProps('is_primary', { type: 'checkbox' })} />
            <Group justify="flex-end">
              <Button type="submit" loading={save.isPending}>Save contact</Button>
            </Group>
          </Stack>
        </form>
      </Modal>
    </Stack>
  );
}

function Invoices({ client }: { client: Client }) {
  const list = useQuery({ queryKey: ['client-invoices', client.id], queryFn: () => api.clientInvoices(client.id) });
  if (list.isLoading) return <Loader size="sm" />;
  if (!list.data?.length) {
    return (
      <Stack align="center" py="xl" gap="sm">
        <Text size="sm" c="dimmed">No invoices for {client.name} yet.</Text>
        <Button size="xs" variant="light" component={Link} to={`/invoices/new?client=${client.id}`}>Create an invoice</Button>
      </Stack>
    );
  }
  return (
    <Table className="sx-table" verticalSpacing="xs">
      <Table.Thead>
        <Table.Tr>
          <Table.Th>Number</Table.Th>
          <Table.Th>Date</Table.Th>
          <Table.Th className="right">Total</Table.Th>
          <Table.Th>Status</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {list.data.map((r) => (
          <Table.Tr key={r.id}>
            <Table.Td><Anchor component={Link} to={`/invoices/${r.id}`} size="sm">{r.number}</Anchor></Table.Td>
            <Table.Td className="num">{fmtDate(r.issue_date)}</Table.Td>
            <Table.Td className="right num">{money(r.total, r.currency)}</Table.Td>
            <Table.Td><StatusBadge status={r.status} /></Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );
}

function StatementTab({ client }: { client: Client }) {
  const st = useQuery({ queryKey: ['statement', client.id], queryFn: () => api.statement(client.id) });
  if (st.isLoading || !st.data) return <Loader size="sm" />;
  const s = st.data;
  return (
    <Stack gap="sm">
      <Group justify="space-between">
        <Text size="sm">
          Balance due{' '}
          <Text span fw={600} c="night.8" className="num">{money(s.balance, client.currency)}</Text>
        </Text>
        <Button
          size="xs"
          variant="default"
          leftSection={<IconDownload size={14} />}
          disabled={!s.lines.length}
          onClick={() =>
            downloadCsv(`statement-${client.name.replace(/\W+/g, '-')}.csv`, [
              ['Date', 'Particulars', 'Debit', 'Credit', 'Balance'],
              ...s.lines.map((l) => [l.date, l.reference, l.debit || '', l.credit || '', l.balance]),
            ])
          }
        >
          Download CSV
        </Button>
      </Group>
      {s.lines.length === 0 ? (
        <Text size="sm" c="dimmed" ta="center" py="lg">No invoices or payments yet.</Text>
      ) : (
        <Table className="sx-table" verticalSpacing="xs">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Date</Table.Th>
              <Table.Th>Particulars</Table.Th>
              <Table.Th className="right">Debit</Table.Th>
              <Table.Th className="right">Credit</Table.Th>
              <Table.Th className="right">Balance</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {s.lines.map((l, i) => (
              <Table.Tr key={i}>
                <Table.Td className="num">{fmtDate(l.date)}</Table.Td>
                <Table.Td>
                  {l.kind === 'invoice' ? (
                    <Anchor component={Link} to={`/invoices/${l.invoice_id}`} size="sm">Invoice {l.reference}</Anchor>
                  ) : (
                    <Text size="sm">{l.reference}</Text>
                  )}
                </Table.Td>
                <Table.Td className="right num">{l.debit ? money(l.debit, client.currency) : ''}</Table.Td>
                <Table.Td className="right num">{l.credit ? money(l.credit, client.currency) : ''}</Table.Td>
                <Table.Td className="right num" fw={500}>{money(l.balance, client.currency)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
    </Stack>
  );
}

export function ClientDrawer({ clientId, onClose }: { clientId: number | null; onClose: () => void }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['client', clientId], queryFn: () => api.client(clientId!), enabled: !!clientId });
  const c = q.data;

  const toggleArchive = async () => {
    if (!c) return;
    await (c.archived ? api.restoreClient(c.id) : api.archiveClient(c.id));
    await qc.invalidateQueries();
    notifications.show({ color: 'green', message: c.archived ? `${c.name} restored` : `${c.name} archived` });
  };

  const remove = () =>
    c &&
    modals.openConfirmModal({
      title: `Delete ${c.name}?`,
      children: <Text size="sm">This removes the client and their contacts. Clients with invoices can only be archived.</Text>,
      labels: { confirm: 'Delete client', cancel: 'Keep' },
      confirmProps: { color: 'red' },
      onConfirm: async () => {
        try {
          await api.deleteClient(c.id);
          await qc.invalidateQueries();
          notifications.show({ color: 'green', message: `${c.name} deleted` });
          onClose();
        } catch (e) {
          notifications.show({ color: 'red', title: 'Not deleted', message: (e as Error).message });
        }
      },
    });

  return (
    <Drawer
      opened={!!clientId}
      onClose={onClose}
      size={720}
      title={
        c && (
          <Group gap="sm" wrap="nowrap">
            <ClientAvatar name={c.name} logo={c.logo} size={40} />
            <div>
              <Text fw={600} size="lg" c="night.8" lh={1.2}>{c.name}</Text>
              <Text size="xs" c="dimmed">
                {c.kind === 'prospect' ? 'Prospect' : 'Client'}
                {c.archived && ', archived'}
              </Text>
            </div>
          </Group>
        )
      }
      styles={{ body: { paddingTop: 8 } }}
    >
      {!c ? (
        <Loader size="sm" />
      ) : (
        <Stack gap="md">
          <Group gap="xs">
            <Button size="xs" component={Link} to={`/invoices/new?client=${c.id}`} leftSection={<IconPlus size={14} />}>
              New invoice
            </Button>
            <Button size="xs" variant="default" component={Link} to={`/clients/${c.id}/edit`} leftSection={<IconEdit size={14} />}>
              Edit
            </Button>
            <Button size="xs" variant="default" onClick={toggleArchive}>
              {c.archived ? 'Restore' : 'Archive'}
            </Button>
            <Button size="xs" variant="subtle" color="red" onClick={remove}>
              Delete
            </Button>
          </Group>
          <Tabs defaultValue="details" keepMounted={false}>
            <Tabs.List mb="md">
              <Tabs.Tab value="details">Details</Tabs.Tab>
              <Tabs.Tab value="contacts">Contacts</Tabs.Tab>
              <Tabs.Tab value="invoices">Invoices</Tabs.Tab>
              <Tabs.Tab value="statement">Statement</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="details"><Details c={c} /></Tabs.Panel>
            <Tabs.Panel value="contacts"><Contacts clientId={c.id} /></Tabs.Panel>
            <Tabs.Panel value="invoices"><Invoices client={c} /></Tabs.Panel>
            <Tabs.Panel value="statement"><StatementTab client={c} /></Tabs.Panel>
          </Tabs>
        </Stack>
      )}
    </Drawer>
  );
}

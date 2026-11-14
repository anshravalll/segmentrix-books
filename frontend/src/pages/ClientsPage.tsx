import { ActionIcon, Button, Group, Menu, Skeleton, Stack, Table, Tabs, Text, TextInput } from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import {
  IconArchive,
  IconDots,
  IconDownload,
  IconEdit,
  IconEye,
  IconFilePlus,
  IconPlus,
  IconRestore,
  IconSearch,
} from '@tabler/icons-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import { api, type Client } from '../api';
import { ClientAvatar, PageHeader } from '../components/bits';
import { ClientDrawer } from '../components/ClientDrawer';
import { downloadCsv, money } from '../lib/format';
import { stateName } from '../lib/states';

const TABS = [
  { value: 'active', label: 'Active' },
  { value: 'prospects', label: 'Prospects' },
  { value: 'archived', label: 'Archived' },
  { value: 'all', label: 'All' },
];

export function ClientsPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'active';
  const openId = params.get('open') ? Number(params.get('open')) : null;
  const [search, setSearch] = useState('');
  const [q] = useDebouncedValue(search, 250);

  const filter =
    tab === 'prospects'
      ? { status: 'active', kind: 'prospect', q }
      : { status: tab, q };
  const list = useQuery({ queryKey: ['clients', filter], queryFn: () => api.clients(filter) });
  const data = list.data ?? [];

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value === null) next.delete(key);
    else next.set(key, value);
    setParams(next);
  };

  const toggleArchive = async (c: Client) => {
    await (c.archived ? api.restoreClient(c.id) : api.archiveClient(c.id));
    await qc.invalidateQueries();
    notifications.show({ color: 'green', message: c.archived ? `${c.name} restored` : `${c.name} archived` });
  };

  const exportCsv = () =>
    downloadCsv('clients.csv', [
      ['Name', 'Type', 'Industry', 'GSTIN', 'PAN', 'Email', 'Phone', 'City', 'State', 'Country', 'Currency',
        'Invoices', 'Total invoiced', 'Outstanding', 'Status', 'Unique key'],
      ...data.map((c) => [
        c.name, c.kind, c.industry, c.gstin, c.pan, c.email, c.phone, c.city, c.state || stateName(c.state_code),
        c.country, c.currency, c.invoice_count, c.total_invoiced, c.outstanding, c.archived ? 'Archived' : 'Active', c.unique_key,
      ]),
    ]);

  const rowMenu = (c: Client) => (
    <Menu position="bottom-end">
      <Menu.Target>
        <ActionIcon variant="subtle" color="gray" aria-label={`Actions for ${c.name}`}>
          <IconDots size={18} />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item leftSection={<IconEye size={16} />} onClick={() => setParam('open', String(c.id))}>View</Menu.Item>
        <Menu.Item leftSection={<IconFilePlus size={16} />} onClick={() => navigate(`/invoices/new?client=${c.id}`)}>
          New invoice
        </Menu.Item>
        <Menu.Item leftSection={<IconEdit size={16} />} onClick={() => navigate(`/clients/${c.id}/edit`)}>Edit</Menu.Item>
        <Menu.Item
          leftSection={c.archived ? <IconRestore size={16} /> : <IconArchive size={16} />}
          onClick={() => toggleArchive(c)}
        >
          {c.archived ? 'Restore' : 'Archive'}
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );

  return (
    <div className="sx-page">
      <PageHeader
        title="Clients"
        actions={
          <>
            <Button variant="default" leftSection={<IconDownload size={16} />} onClick={exportCsv} disabled={!data.length}>
              Download CSV
            </Button>
            <Button component={Link} to="/clients/new" leftSection={<IconPlus size={16} />}>
              Add client
            </Button>
          </>
        }
      />

      <div className="sx-surface">
        <Group justify="space-between" px="md" pt={6} wrap="wrap">
          <Tabs value={tab} onChange={(v) => setParams(v === 'active' ? {} : { tab: v! })}>
            <Tabs.List>
              {TABS.map((t) => (
                <Tabs.Tab key={t.value} value={t.value}>{t.label}</Tabs.Tab>
              ))}
            </Tabs.List>
          </Tabs>
        </Group>
        <Group p="md" gap="sm">
          <TextInput
            placeholder="Search name, GSTIN, email or city"
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(e) => setSearch(e.currentTarget.value)}
            w={{ base: '100%', sm: 320 }}
            aria-label="Search clients"
          />
          <Text size="sm" c="dimmed" ml="auto">
            {list.isSuccess && `${data.length} ${data.length === 1 ? 'client' : 'clients'}`}
          </Text>
        </Group>

        <Stack gap={0} hiddenFrom="sm">
          {list.isLoading && Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} h={56} m="md" mb={0} />)}
          {data.map((c) => (
            <div key={c.id} className="sx-row-card" onClick={() => setParam('open', String(c.id))}>
              <Group gap="sm" wrap="nowrap" align="flex-start">
                <ClientAvatar name={c.name} logo={c.logo} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <Text size="sm" fw={600} truncate>{c.name}</Text>
                  <Text size="xs" c="dimmed" truncate>
                    {[c.kind === 'prospect' ? 'Prospect' : 'Client', c.city].filter(Boolean).join(' · ')}
                  </Text>
                  {c.outstanding > 0 && (
                    <Text size="xs" fw={600} c="night.8" className="num" mt={2}>
                      {money(c.outstanding, c.currency, { decimals: false })} outstanding
                    </Text>
                  )}
                </div>
                <div onClick={(e) => e.stopPropagation()}>{rowMenu(c)}</div>
              </Group>
            </div>
          ))}
        </Stack>

        <Table.ScrollContainer minWidth={600} visibleFrom="sm">
          <Table className="sx-table" verticalSpacing="sm" horizontalSpacing="md">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Name</Table.Th>
                <Table.Th visibleFrom="lg">Industry</Table.Th>
                <Table.Th>GSTIN</Table.Th>
                <Table.Th visibleFrom="lg">Location</Table.Th>
                <Table.Th className="right">Invoiced</Table.Th>
                <Table.Th className="right">Outstanding</Table.Th>
                <Table.Th w={48} />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {list.isLoading &&
                Array.from({ length: 5 }).map((_, i) => (
                  <Table.Tr key={i}>
                    <Table.Td colSpan={7}><Skeleton h={22} /></Table.Td>
                  </Table.Tr>
                ))}
              {data.map((c) => (
                <Table.Tr key={c.id} onClick={() => setParam('open', String(c.id))}>
                  <Table.Td>
                    <Group gap="sm" wrap="nowrap">
                      <ClientAvatar name={c.name} logo={c.logo} />
                      <div style={{ minWidth: 0 }}>
                        <Text size="sm" fw={500} truncate maw={{ base: 200, lg: 280 }}>{c.name}</Text>
                        <Text size="xs" c="dimmed">
                          {c.kind === 'prospect' ? 'Prospect' : 'Client'}
                          {c.alias && `, ${c.alias}`}
                        </Text>
                      </div>
                    </Group>
                  </Table.Td>
                  <Table.Td visibleFrom="lg"><Text size="sm" c={c.industry ? undefined : 'dimmed'}>{c.industry || '-'}</Text></Table.Td>
                  <Table.Td className="num"><Text size="sm" c={c.gstin ? undefined : 'dimmed'}>{c.gstin || '-'}</Text></Table.Td>
                  <Table.Td visibleFrom="lg">
                    <Text size="sm">
                      {[c.city, c.country === 'India' ? stateName(c.state_code) || c.state : c.country].filter(Boolean).join(', ') || '-'}
                    </Text>
                  </Table.Td>
                  <Table.Td className="right num">{money(c.total_invoiced, c.currency, { decimals: false })}</Table.Td>
                  <Table.Td className="right num" fw={c.outstanding > 0 ? 600 : undefined} c={c.outstanding > 0 ? 'night.8' : 'dimmed'}>
                    {money(c.outstanding, c.currency, { decimals: false })}
                  </Table.Td>
                  <Table.Td onClick={(e) => e.stopPropagation()}>
                    {rowMenu(c)}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>

        {list.isSuccess && data.length === 0 && (
          <Stack align="center" gap={8} py={56}>
            <Text fw={500}>
              {q ? 'No clients match that search.' : tab === 'archived' ? 'No archived clients.' : tab === 'prospects' ? 'No prospects yet.' : 'No clients yet.'}
            </Text>
            {!q && tab !== 'archived' && (
              <Button variant="light" component={Link} to="/clients/new" mt={4}>Add your first client</Button>
            )}
          </Stack>
        )}
      </div>

      <ClientDrawer clientId={openId} onClose={() => setParam('open', null)} />
    </div>
  );
}

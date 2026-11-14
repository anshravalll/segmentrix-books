import {
  ActionIcon,
  Alert,
  Anchor,
  Button,
  Divider,
  Grid,
  Group,
  Loader,
  Menu,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import {
  IconArrowLeft,
  IconCash,
  IconChevronDown,
  IconCopy,
  IconEdit,
  IconFileExport,
  IconPrinter,
  IconRestore,
  IconTrash,
  IconX,
} from '@tabler/icons-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { api, type Payment } from '../api';
import { StatusBadge } from '../components/bits';
import { docFromInvoice } from '../components/InvoiceDocument';
import { SheetPreview } from '../components/SheetPreview';
import { PaymentModal } from '../components/PaymentModal';
import { useInvoiceActions } from '../components/useInvoiceActions';
import { fmtDate, money } from '../lib/format';

export function InvoiceViewPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const actions = useInvoiceActions();
  const [paying, setPaying] = useState(false);
  const q = useQuery({ queryKey: ['invoice', id], queryFn: () => api.invoice(id) });

  if (q.isLoading) {
    return (
      <Group justify="center" py={80}>
        <Loader />
      </Group>
    );
  }
  if (!q.data) {
    return (
      <div className="sx-page">
        <Alert color="red" title="Invoice not found">
          It may have been deleted permanently. <Anchor component={Link} to="/invoices">Back to invoices</Anchor>
        </Alert>
      </div>
    );
  }

  const inv = q.data;
  const isInvoice = inv.doc_type === 'invoice';
  const removePayment = (p: Payment) =>
    modals.openConfirmModal({
      title: 'Remove this payment?',
      children: (
        <Text size="sm">
          {money(p.amount + p.tds, inv.currency)} received on {fmtDate(p.paid_on)} will be removed and the balance goes
          back up.
        </Text>
      ),
      labels: { confirm: 'Remove payment', cancel: 'Keep it' },
      confirmProps: { color: 'red' },
      onConfirm: async () => {
        await api.deletePayment(p.id);
        await qc.invalidateQueries();
        notifications.show({ color: 'green', message: 'Payment removed' });
      },
    });

  return (
    <div className="sx-page" style={{ maxWidth: 1400 }}>
      <Group justify="space-between" mb="lg" wrap="wrap" gap="sm">
        <Group gap="sm">
          <ActionIcon variant="subtle" color="gray" component={Link} to="/invoices" aria-label="Back to invoices">
            <IconArrowLeft size={20} />
          </ActionIcon>
          <div>
            <Group gap="sm">
              <Title order={1} c="night.8">{inv.number}</Title>
              <StatusBadge status={inv.status} />
            </Group>
            <Text size="sm" c="dimmed">
              {isInvoice ? 'Invoice' : 'Proforma invoice'} for{' '}
              <Anchor component={Link} to={`/clients?open=${inv.client_id}`} size="sm">
                {inv.client_name}
              </Anchor>
              , issued {fmtDate(inv.issue_date)}
            </Text>
          </div>
        </Group>

        {inv.deleted ? (
          <Button leftSection={<IconRestore size={16} />} onClick={() => actions.restore(inv)}>
            Restore
          </Button>
        ) : (
          <Group gap="sm">
            {isInvoice && inv.balance > 0 && !inv.cancelled && (
              <Button leftSection={<IconCash size={16} />} onClick={() => setPaying(true)}>
                Record payment
              </Button>
            )}
            {!isInvoice && inv.status === 'open' && (
              <Button leftSection={<IconFileExport size={16} />} onClick={() => actions.convert(inv)}>
                Convert to invoice
              </Button>
            )}
            <Button
              variant="default"
              leftSection={<IconPrinter size={16} />}
              component="a"
              href={`/invoices/${inv.id}/print`}
              target="_blank"
            >
              Print or save PDF
            </Button>
            <Button variant="default" leftSection={<IconEdit size={16} />} component={Link} to={`/invoices/${inv.id}/edit`}>
              Edit
            </Button>
            <Menu position="bottom-end">
              <Menu.Target>
                <Button variant="default" rightSection={<IconChevronDown size={14} />}>
                  More
                </Button>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Item leftSection={<IconCopy size={16} />} onClick={() => actions.duplicate(inv)}>
                  Duplicate
                </Menu.Item>
                {isInvoice &&
                  (inv.cancelled ? (
                    <Menu.Item leftSection={<IconRestore size={16} />} onClick={() => actions.reopen(inv)}>
                      Reopen
                    </Menu.Item>
                  ) : (
                    <Menu.Item leftSection={<IconX size={16} />} onClick={() => actions.cancel(inv)}>
                      Mark as cancelled
                    </Menu.Item>
                  ))}
                <Menu.Divider />
                <Menu.Item
                  color="red"
                  leftSection={<IconTrash size={16} />}
                  onClick={() => actions.remove(inv, () => navigate('/invoices'))}
                >
                  Delete
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
        )}
      </Group>

      <Grid gutter="xl" align="flex-start">
        <Grid.Col span={{ base: 12, lg: 8 }}>
          <div className="sx-desk" style={{ position: 'static' }}>
            <SheetPreview doc={docFromInvoice(inv)} />
          </div>
        </Grid.Col>

        <Grid.Col span={{ base: 12, lg: 4 }}>
          <Stack gap="lg">
            {isInvoice ? (
              <section className="sx-surface" style={{ padding: 20 }}>
                <Title order={2} mb="md">Payments</Title>
                <Stack gap={6}>
                  <Group justify="space-between">
                    <Text size="sm" c="dimmed">Invoice total</Text>
                    <Text size="sm" className="num">{money(inv.total, inv.currency)}</Text>
                  </Group>
                  <Group justify="space-between">
                    <Text size="sm" c="dimmed">Received</Text>
                    <Text size="sm" className="num">{money(inv.paid, inv.currency)}</Text>
                  </Group>
                  <Divider my={4} />
                  <Group justify="space-between">
                    <Text fw={600}>Balance due</Text>
                    <Text fw={600} c={inv.status === 'overdue' ? 'red.8' : 'night.8'} className="num">
                      {money(inv.balance, inv.currency)}
                    </Text>
                  </Group>
                  {inv.due_date && inv.balance > 0 && (
                    <Text size="xs" c="dimmed">Due {fmtDate(inv.due_date)}</Text>
                  )}
                </Stack>

                {inv.payments.length > 0 && (
                  <Stack gap={0} mt="lg">
                    {inv.payments.map((p) => (
                      <Group key={p.id} justify="space-between" py={10} style={{ borderTop: '1px solid var(--sx-rule)' }} wrap="nowrap">
                        <div>
                          <Text size="sm" fw={500} className="num">
                            {money(p.amount, inv.currency)}
                            {p.tds > 0 && (
                              <Text span size="xs" c="dimmed"> + TDS {money(p.tds, inv.currency)}</Text>
                            )}
                          </Text>
                          <Text size="xs" c="dimmed">
                            {fmtDate(p.paid_on)}, {p.method}
                            {p.reference && `, ${p.reference}`}
                          </Text>
                        </div>
                        <ActionIcon variant="subtle" color="gray" onClick={() => removePayment(p)} aria-label="Remove payment">
                          <IconTrash size={16} />
                        </ActionIcon>
                      </Group>
                    ))}
                  </Stack>
                )}
                {inv.payments.length === 0 && !inv.cancelled && (
                  <Text size="sm" c="dimmed" mt="md">
                    No payments yet. Record one when the money reaches your bank.
                  </Text>
                )}
              </section>
            ) : (
              <section className="sx-surface" style={{ padding: 20 }}>
                <Title order={2} mb="xs">Proforma invoice</Title>
                <Text size="sm" c="dimmed">
                  A proforma is a quote-style bill. It isn’t counted as money owed until you convert it to an invoice.
                </Text>
              </section>
            )}

            {(inv.converted_from_id || inv.converted_to_id) && (
              <section className="sx-surface" style={{ padding: 20 }}>
                {inv.converted_from_id && (
                  <Text size="sm">
                    Created from{' '}
                    <Anchor component={Link} to={`/invoices/${inv.converted_from_id}`}>its proforma invoice</Anchor>.
                  </Text>
                )}
                {inv.converted_to_id && (
                  <Text size="sm">
                    Converted to{' '}
                    <Anchor component={Link} to={`/invoices/${inv.converted_to_id}`}>an invoice</Anchor>.
                  </Text>
                )}
              </section>
            )}

            <Text size="xs" c="dimmed" px={4}>
              The invoice keeps the client and business details as they were when it was saved. Editing it refreshes
              them.
            </Text>
          </Stack>
        </Grid.Col>
      </Grid>

      {isInvoice && <PaymentModal invoice={paying ? inv : null} onClose={() => setPaying(false)} />}
    </div>
  );
}

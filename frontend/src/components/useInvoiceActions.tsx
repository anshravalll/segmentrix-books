import { Text } from '@mantine/core';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';

import { api, type InvoiceRow } from '../api';

/** Row and page actions shared by the invoice list and the invoice view. */
export function useInvoiceActions() {
  const qc = useQueryClient();
  const navigate = useNavigate();

  const run = async (fn: () => Promise<unknown>, done: string) => {
    try {
      const out = await fn();
      await qc.invalidateQueries();
      notifications.show({ color: 'green', message: done });
      return out;
    } catch (e) {
      notifications.show({ color: 'red', title: 'That didn’t work', message: (e as Error).message });
      return undefined;
    }
  };

  const label = (r: InvoiceRow) => (r.doc_type === 'proforma' ? 'Proforma invoice' : 'Invoice');

  return {
    duplicate: async (r: InvoiceRow) => {
      const inv = (await run(() => api.duplicateInvoice(r.id), `${label(r)} duplicated`)) as
        | { id: number }
        | undefined;
      if (inv) navigate(`/invoices/${inv.id}/edit`);
    },
    convert: async (r: InvoiceRow) => {
      const inv = (await run(() => api.convertProforma(r.id), 'Converted to invoice')) as
        | { id: number }
        | undefined;
      if (inv) navigate(`/invoices/${inv.id}`);
    },
    remove: (r: InvoiceRow, after?: () => void) =>
      modals.openConfirmModal({
        title: `Delete ${r.number}?`,
        children: (
          <Text size="sm">
            It moves to the Deleted tab and stops counting towards receivables. You can restore it from there.
          </Text>
        ),
        labels: { confirm: 'Delete', cancel: 'Keep it' },
        confirmProps: { color: 'red' },
        onConfirm: async () => {
          await run(() => api.deleteInvoice(r.id), `${r.number} deleted`);
          after?.();
        },
      }),
    restore: (r: InvoiceRow) => run(() => api.restoreInvoice(r.id), `${r.number} restored`),
    purge: (r: InvoiceRow) =>
      modals.openConfirmModal({
        title: `Delete ${r.number} for good?`,
        children: <Text size="sm">The invoice, its lines and its payments are removed permanently.</Text>,
        labels: { confirm: 'Delete permanently', cancel: 'Cancel' },
        confirmProps: { color: 'red' },
        onConfirm: () => run(() => api.purgeInvoice(r.id), `${r.number} permanently deleted`),
      }),
    cancel: (r: InvoiceRow) =>
      modals.openConfirmModal({
        title: `Mark ${r.number} as cancelled?`,
        children: (
          <Text size="sm">
            The number stays used, so the series has no gaps. Cancelled invoices don’t count as money owed.
          </Text>
        ),
        labels: { confirm: 'Mark cancelled', cancel: 'Keep it' },
        confirmProps: { color: 'red' },
        onConfirm: () => run(() => api.cancelInvoice(r.id), `${r.number} cancelled`),
      }),
    reopen: (r: InvoiceRow) => run(() => api.reopenInvoice(r.id), `${r.number} reopened`),
  };
}

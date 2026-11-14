import { Button, Group, Modal, NumberInput, Select, Stack, Text, TextInput } from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { api, type InvoiceRow } from '../api';
import { isoDate, money } from '../lib/format';

interface PaymentForm {
  paid_on: Date | null;
  amount: number | string;
  tds: number | string;
  method: string;
  reference: string;
  note: string;
}

const METHODS = ['Bank transfer', 'UPI', 'Cheque', 'Cash', 'Card', 'Other'];

export function PaymentModal({ invoice, onClose }: { invoice: InvoiceRow | null; onClose: () => void }) {
  const qc = useQueryClient();
  const form = useForm<PaymentForm>({
    initialValues: {
      paid_on: new Date(),
      amount: 0,
      tds: 0,
      method: 'Bank transfer',
      reference: '',
      note: '',
    },
    validate: {
      paid_on: (v) => (v ? null : 'Choose the date the money arrived'),
      amount: (v, all) =>
        Number(v) + Number(all.tds) > 0 ? null : 'Enter the amount received or the TDS deducted',
    },
  });

  useEffect(() => {
    if (invoice) {
      form.setValues({ paid_on: new Date(), amount: invoice.balance, tds: 0, method: 'Bank transfer', reference: '', note: '' });
      form.resetDirty();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoice?.id]);

  const save = useMutation({
    mutationFn: (v: PaymentForm) =>
      api.addPayment(invoice!.id, {
        paid_on: isoDate(v.paid_on)!,
        amount: Number(v.amount) || 0,
        tds: Number(v.tds) || 0,
        method: v.method,
        reference: v.reference,
        note: v.note,
      }),
    onSuccess: () => {
      qc.invalidateQueries();
      notifications.show({ color: 'green', message: `Payment recorded on ${invoice!.number}` });
      onClose();
    },
    onError: (e: Error) => notifications.show({ color: 'red', title: 'Payment not recorded', message: e.message }),
  });

  const settling = Number(form.values.amount || 0) + Number(form.values.tds || 0);
  const left = invoice ? Math.max(invoice.balance - settling, 0) : 0;

  return (
    <Modal opened={!!invoice} onClose={onClose} title={<Text fw={600}>Record payment</Text>} size="md">
      {invoice && (
        <form onSubmit={form.onSubmit((v) => save.mutate(v))}>
          <Stack gap="sm">
            <Text size="sm" c="dimmed">
              {invoice.number} for {invoice.client_name}. Balance due{' '}
              <Text span fw={600} c="night.8" className="num">
                {money(invoice.balance, invoice.currency)}
              </Text>
            </Text>
            <Group grow align="flex-start">
              <NumberInput
                label="Amount received"
                withAsterisk
                thousandSeparator=","
                decimalScale={2}
                min={0}
                data-autofocus
                {...form.getInputProps('amount')}
              />
              <NumberInput
                label="TDS deducted"
                description="Counts towards settling the invoice"
                thousandSeparator=","
                decimalScale={2}
                min={0}
                {...form.getInputProps('tds')}
              />
            </Group>
            <Group grow align="flex-start">
              <DateInput label="Received on" withAsterisk valueFormat="MMM DD, YYYY" {...form.getInputProps('paid_on')} />
              <Select label="Method" data={METHODS} {...form.getInputProps('method')} />
            </Group>
            <TextInput label="Reference" placeholder="UTR, cheque number" {...form.getInputProps('reference')} />
            <TextInput label="Note" {...form.getInputProps('note')} />
            <Group justify="space-between" mt="xs">
              <Text size="sm" c="dimmed" className="num">
                {left > 0 ? `${money(left, invoice.currency)} will remain due` : 'This settles the invoice'}
              </Text>
              <Button type="submit" loading={save.isPending}>
                Record payment
              </Button>
            </Group>
          </Stack>
        </form>
      )}
    </Modal>
  );
}

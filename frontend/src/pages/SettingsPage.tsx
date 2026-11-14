import {
  Button,
  FileButton,
  Group,
  Image,
  Loader,
  NumberInput,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';

import { api, type Business } from '../api';
import { PageHeader } from '../components/bits';
import { fileToDataUrl, fiscalYear } from '../lib/format';
import { stateName, stateOptions } from '../lib/states';

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="sx-surface" style={{ padding: 24 }}>
      <Title order={2} mb={hint ? 2 : 'md'}>{title}</Title>
      {hint && <Text size="sm" c="dimmed" mb="md">{hint}</Text>}
      {children}
    </section>
  );
}

function ImagePicker({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: string | null;
  onChange: (v: string | null) => void;
}) {
  return (
    <div>
      <Text size="sm" fw={500} mb={4}>{label}</Text>
      <div
        style={{
          height: 110,
          border: '1px dashed var(--sx-rule)',
          borderRadius: 8,
          display: 'grid',
          placeItems: 'center',
          background: '#fbfcfe',
          padding: 8,
        }}
      >
        {value ? (
          <Image src={value} alt={label} mah={92} maw="100%" fit="contain" />
        ) : (
          <Text size="xs" c="dimmed">{hint}</Text>
        )}
      </div>
      <Group gap="xs" mt={8}>
        <FileButton
          accept="image/png,image/jpeg,image/svg+xml,image/webp"
          onChange={async (f) => {
            if (!f) return;
            if (f.size > 1_500_000) {
              notifications.show({ color: 'red', message: 'Choose an image under 1.5 MB' });
              return;
            }
            onChange(await fileToDataUrl(f));
          }}
        >
          {(props) => <Button size="xs" variant="default" {...props}>{value ? 'Replace' : 'Upload'}</Button>}
        </FileButton>
        {value && (
          <Button size="xs" variant="subtle" color="gray" onClick={() => onChange(null)}>Remove</Button>
        )}
      </Group>
    </div>
  );
}

const EMPTY_BUSINESS: Business = {
  name: '', street: '', city: '', state: '', state_code: '', pincode: '', country: 'India',
  gstin: '', pan: '', email: '', phone: '', website: '', logo: null, signature: null,
  signature_label: 'Authorised Signatory', bank_account_name: '', bank_account_number: '',
  bank_ifsc: '', bank_account_type: 'Current', bank_name: '', upi_id: '', invoice_prefix: 'INV',
  proforma_prefix: 'PI', default_due_days: 15, default_terms: '', default_notes: '',
};

export function SettingsPage() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['business'], queryFn: api.business });
  const form = useForm<Business>({
    initialValues: EMPTY_BUSINESS,
    validate: {
      name: (v) => (v?.trim() ? null : 'Enter your business name, it prints on every invoice'),
      state_code: (v) => (v ? null : 'Choose your state, it decides CGST/SGST or IGST'),
      invoice_prefix: (v) => (v?.trim() && !v.includes('/') ? null : 'Use letters only, without a slash'),
      proforma_prefix: (v) => (v?.trim() && !v.includes('/') ? null : 'Use letters only, without a slash'),
    },
  });

  useEffect(() => {
    if (q.data) {
      form.setValues(q.data);
      form.resetDirty();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data]);

  const save = useMutation({
    mutationFn: (v: Business) => api.saveBusiness({ ...v, state: stateName(v.state_code) }),
    onSuccess: () => {
      qc.invalidateQueries();
      notifications.show({ color: 'green', message: 'Business settings saved' });
    },
    onError: (e: Error) => notifications.show({ color: 'red', title: 'Not saved', message: e.message }),
  });

  if (!q.data) {
    return (
      <Group justify="center" py={80}>
        <Loader />
      </Group>
    );
  }

  const v = form.values;
  const fy = fiscalYear(new Date());

  return (
    <div className="sx-page" style={{ maxWidth: 920 }}>
      <PageHeader title="Business settings" subtitle="What prints in the “Billed by” part of every invoice." />
      <form onSubmit={form.onSubmit((val) => save.mutate(val))}>
        <Stack gap="lg">
          <Section title="Your business">
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <TextInput label="Business name" withAsterisk {...form.getInputProps('name')} />
              <TextInput label="GSTIN" {...form.getInputProps('gstin')} onChange={(e) => form.setFieldValue('gstin', e.currentTarget.value.toUpperCase())} />
              <TextInput label="PAN" {...form.getInputProps('pan')} onChange={(e) => form.setFieldValue('pan', e.currentTarget.value.toUpperCase())} />
              <Select label="State" withAsterisk data={stateOptions} searchable {...form.getInputProps('state_code')} />
              <TextInput label="City" {...form.getInputProps('city')} />
              <TextInput label="PIN code" {...form.getInputProps('pincode')} />
            </SimpleGrid>
            <Textarea label="Street address" autosize minRows={2} mt="sm" {...form.getInputProps('street')} />
            <SimpleGrid cols={{ base: 1, sm: 3 }} mt="sm">
              <TextInput label="Email" {...form.getInputProps('email')} />
              <TextInput label="Phone" {...form.getInputProps('phone')} />
              <TextInput label="Website" {...form.getInputProps('website')} />
            </SimpleGrid>
          </Section>

          <Section title="Logo and signature">
            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xl">
              <ImagePicker
                label="Invoice logo"
                hint="A dark logo on a transparent background prints best"
                value={v.logo}
                onChange={(x) => form.setFieldValue('logo', x)}
              />
              <div>
                <ImagePicker
                  label="Signature and stamp"
                  hint="PNG with a transparent background"
                  value={v.signature}
                  onChange={(x) => form.setFieldValue('signature', x)}
                />
                <TextInput label="Signature label" mt="sm" {...form.getInputProps('signature_label')} />
              </div>
            </SimpleGrid>
          </Section>

          <Section title="Bank details" hint="Printed on invoices so clients know where to pay.">
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <TextInput label="Account name" {...form.getInputProps('bank_account_name')} />
              <TextInput label="Account number" {...form.getInputProps('bank_account_number')} />
              <TextInput label="IFSC" {...form.getInputProps('bank_ifsc')} onChange={(e) => form.setFieldValue('bank_ifsc', e.currentTarget.value.toUpperCase())} />
              <Select label="Account type" data={['Current', 'Savings']} {...form.getInputProps('bank_account_type')} />
              <TextInput label="Bank" {...form.getInputProps('bank_name')} />
              <TextInput label="UPI ID" placeholder="name@bank" {...form.getInputProps('upi_id')} />
            </SimpleGrid>
          </Section>

          <Section title="Numbering and defaults">
            <SimpleGrid cols={{ base: 1, sm: 3 }}>
              <TextInput
                label="Invoice prefix"
                withAsterisk
                description={`Next: ${v.invoice_prefix || 'INV'}/${fy}/…`}
                {...form.getInputProps('invoice_prefix')}
              />
              <TextInput
                label="Proforma prefix"
                withAsterisk
                description={`Next: ${v.proforma_prefix || 'PI'}/${fy}/…`}
                {...form.getInputProps('proforma_prefix')}
              />
              <NumberInput
                label="Payment due in (days)"
                description="When the client has no setting of its own"
                min={0}
                {...form.getInputProps('default_due_days')}
              />
            </SimpleGrid>
            <Text size="xs" c="dimmed" mt="sm">
              Numbers restart at 00001 each financial year (April to March). To continue an existing series, type the first
              number yourself on the invoice, for example {v.invoice_prefix || 'INV'}/{fy}/00031; the next ones follow on from it.
            </Text>
            <Textarea label="Default notes" autosize minRows={2} mt="md" {...form.getInputProps('default_notes')} />
            <Textarea label="Default terms and conditions" autosize minRows={2} mt="sm" {...form.getInputProps('default_terms')} />
          </Section>

          <Group justify="flex-end" style={{ position: 'sticky', bottom: 12 }}>
            <Button type="submit" loading={save.isPending} disabled={!form.isDirty()}>
              Save settings
            </Button>
          </Group>
        </Stack>
      </form>
    </div>
  );
}

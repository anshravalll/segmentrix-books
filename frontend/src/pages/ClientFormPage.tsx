import {
  ActionIcon,
  Button,
  Checkbox,
  FileButton,
  Group,
  Loader,
  NumberInput,
  Radio,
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
import { IconArrowLeft, IconPlus, IconTrash } from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { api, type ClientInput } from '../api';
import { ClientAvatar } from '../components/bits';
import { fileToDataUrl } from '../lib/format';
import { COUNTRIES, CURRENCIES, INDUSTRIES, stateName, stateOptions } from '../lib/states';

export const emptyClient = (): ClientInput => ({
  kind: 'client',
  name: '',
  industry: '',
  logo: null,
  currency: 'INR',
  gstin: '',
  pan: '',
  entity_type: 'company',
  tax_treatment: 'registered',
  street: '',
  city: '',
  state: '',
  state_code: '',
  pincode: '',
  country: 'India',
  shipping_addresses: [],
  alias: '',
  email: '',
  phone: '',
  show_email_on_invoice: false,
  show_phone_on_invoice: false,
  default_due_days: null,
  notes: '',
  custom_fields: [],
});

export const TAX_TREATMENTS = [
  { value: 'registered', label: 'Registered business (B2B)' },
  { value: 'unregistered', label: 'Unregistered business' },
  { value: 'consumer', label: 'Consumer (B2C)' },
  { value: 'sez', label: 'SEZ unit or developer' },
  { value: 'overseas', label: 'Overseas' },
];

const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="sx-surface" style={{ padding: 24 }}>
      <Title order={2} mb={hint ? 2 : 'md'}>{title}</Title>
      {hint && <Text size="sm" c="dimmed" mb="md">{hint}</Text>}
      {children}
    </section>
  );
}

export function ClientFormPage() {
  const { id } = useParams();
  const editing = id ? Number(id) : null;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const existing = useQuery({ queryKey: ['client', editing], queryFn: () => api.client(editing!), enabled: !!editing });

  const form = useForm<ClientInput>({
    initialValues: emptyClient(),
    validate: {
      name: (v) => (v.trim() ? null : "Enter the client's business name"),
      gstin: (v) => (!v || GSTIN_RE.test(v.trim().toUpperCase()) ? null : 'A GSTIN has 15 characters, like 24AAJCR8656B1ZA'),
      pan: (v) => (!v || /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v.trim().toUpperCase()) ? null : 'A PAN has 10 characters, like AAJCR8656B'),
      email: (v) => (!v || /^\S+@\S+\.\S+$/.test(v) ? null : 'Enter a valid email address'),
    },
  });

  useEffect(() => {
    if (existing.data) {
      const { id: _i, unique_key: _u, archived: _a, created_at: _c, invoice_count: _n, total_invoiced: _t, outstanding: _o, ...rest } =
        existing.data;
      form.setValues(rest);
      form.resetDirty();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing.data]);

  // Fill state and PAN from the GSTIN: its first two digits are the state code, the next ten are the PAN.
  const onGstin = (raw: string) => {
    const g = raw.toUpperCase().trim();
    form.setFieldValue('gstin', g);
    if (GSTIN_RE.test(g)) {
      if (!form.values.state_code) form.setFieldValue('state_code', g.slice(0, 2));
      if (!form.values.pan) form.setFieldValue('pan', g.slice(2, 12));
    }
  };

  const save = useMutation({
    mutationFn: (v: ClientInput) => {
      const body = { ...v, state: v.country === 'India' ? stateName(v.state_code) : v.state };
      return editing ? api.updateClient(editing, body) : api.createClient(body);
    },
    onSuccess: (c) => {
      qc.invalidateQueries();
      notifications.show({ color: 'green', message: `${c.name} saved` });
      navigate(`/clients?open=${c.id}`);
    },
    onError: (e: Error) => notifications.show({ color: 'red', title: 'Client not saved', message: e.message }),
  });

  if (editing && existing.isLoading) {
    return (
      <Group justify="center" py={80}>
        <Loader />
      </Group>
    );
  }

  const v = form.values;
  const india = v.country === 'India';

  return (
    <div className="sx-page" style={{ maxWidth: 920 }}>
      <Group gap="sm" mb="lg">
        <ActionIcon variant="subtle" color="gray" component={Link} to="/clients" aria-label="Back to clients">
          <IconArrowLeft size={20} />
        </ActionIcon>
        <Title order={1} c="night.8">{editing ? `Edit ${existing.data?.name}` : 'Add a client'}</Title>
      </Group>

      <form onSubmit={form.onSubmit((val) => save.mutate(val))}>
        <Stack gap="lg">
          <Section title="Basic information">
            <Group align="flex-start" gap="lg" mb="md">
              <ClientAvatar name={v.name || '?'} logo={v.logo} size={64} />
              <Stack gap={6}>
                <Group gap="xs">
                  <FileButton
                    accept="image/png,image/jpeg,image/svg+xml,image/webp"
                    onChange={async (f) => f && form.setFieldValue('logo', await fileToDataUrl(f))}
                  >
                    {(props) => <Button variant="default" size="xs" {...props}>Upload logo</Button>}
                  </FileButton>
                  {v.logo && (
                    <Button variant="subtle" color="gray" size="xs" onClick={() => form.setFieldValue('logo', null)}>
                      Remove
                    </Button>
                  )}
                </Group>
                <Text size="xs" c="dimmed">Without a logo, the first letter of the name is shown.</Text>
              </Stack>
            </Group>
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <TextInput label="Business name" withAsterisk {...form.getInputProps('name')} />
              <Select
                label="Relationship"
                data={[
                  { value: 'client', label: 'Client' },
                  { value: 'prospect', label: 'Prospect' },
                ]}
                {...form.getInputProps('kind')}
              />
              <Select label="Industry" data={INDUSTRIES} searchable clearable allowDeselect {...form.getInputProps('industry')} value={v.industry || null} onChange={(x) => form.setFieldValue('industry', x ?? '')} />
              <Select label="Currency" data={CURRENCIES} {...form.getInputProps('currency')} />
            </SimpleGrid>
          </Section>

          <Section title="Tax information">
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <TextInput
                label="GSTIN"
                placeholder="24AAJCR8656B1ZA"
                description="State and PAN are filled in from it"
                {...form.getInputProps('gstin')}
                onChange={(e) => onGstin(e.currentTarget.value)}
              />
              <TextInput label="PAN" {...form.getInputProps('pan')} onChange={(e) => form.setFieldValue('pan', e.currentTarget.value.toUpperCase())} />
              <Select label="Tax treatment" data={TAX_TREATMENTS} {...form.getInputProps('tax_treatment')} />
              <Radio.Group label="Client type" {...form.getInputProps('entity_type')}>
                <Group mt={8}>
                  <Radio value="company" label="Company" />
                  <Radio value="individual" label="Individual" />
                </Group>
              </Radio.Group>
            </SimpleGrid>
          </Section>

          <Section title="Billing address">
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <Select label="Country" data={COUNTRIES} searchable {...form.getInputProps('country')} />
              {india ? (
                <Select label="State" data={stateOptions} searchable {...form.getInputProps('state_code')} />
              ) : (
                <TextInput label="State or province" {...form.getInputProps('state')} />
              )}
              <TextInput label="City" {...form.getInputProps('city')} />
              <TextInput label={india ? 'PIN code' : 'Postal code'} {...form.getInputProps('pincode')} />
            </SimpleGrid>
            <Textarea label="Street address" autosize minRows={2} mt="sm" {...form.getInputProps('street')} />
          </Section>

          <Section title="Shipping addresses" hint="Only needed if goods or staff go somewhere other than the billing address.">
            <Stack gap="md">
              {v.shipping_addresses.map((_, i) => (
                <div key={i} className="sx-item-card">
                  <Group justify="space-between" mb="xs">
                    <Text size="sm" fw={500}>Address {i + 1}</Text>
                    <ActionIcon variant="subtle" color="gray" onClick={() => form.removeListItem('shipping_addresses', i)} aria-label={`Remove address ${i + 1}`}>
                      <IconTrash size={16} />
                    </ActionIcon>
                  </Group>
                  <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
                    <TextInput label="Name" size="xs" {...form.getInputProps(`shipping_addresses.${i}.name`)} />
                    <Select label="Country" size="xs" data={COUNTRIES} searchable {...form.getInputProps(`shipping_addresses.${i}.country`)} />
                    <Select label="State" size="xs" data={stateOptions} searchable {...form.getInputProps(`shipping_addresses.${i}.state_code`)} />
                    <TextInput label="City" size="xs" {...form.getInputProps(`shipping_addresses.${i}.city`)} />
                    <TextInput label="PIN code" size="xs" {...form.getInputProps(`shipping_addresses.${i}.pincode`)} />
                  </SimpleGrid>
                  <Textarea label="Street address" size="xs" autosize mt="xs" {...form.getInputProps(`shipping_addresses.${i}.street`)} />
                </div>
              ))}
              <Group gap="sm">
                <Button
                  variant="light"
                  size="xs"
                  leftSection={<IconPlus size={14} />}
                  onClick={() =>
                    form.insertListItem('shipping_addresses', { name: '', street: '', city: '', state_code: '', pincode: '', country: 'India' })
                  }
                >
                  Add shipping address
                </Button>
                <Button
                  variant="subtle"
                  size="xs"
                  onClick={() =>
                    form.insertListItem('shipping_addresses', {
                      name: v.name, street: v.street, city: v.city, state_code: v.state_code, pincode: v.pincode, country: v.country,
                    })
                  }
                >
                  Copy billing address
                </Button>
              </Group>
            </Stack>
          </Section>

          <Section title="Additional details">
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <TextInput label="Alias" description="A short name you use for them" {...form.getInputProps('alias')} />
              <NumberInput
                label="Payment due in (days)"
                description="Sets the due date on new invoices"
                min={0}
                {...form.getInputProps('default_due_days')}
                value={v.default_due_days ?? ''}
                onChange={(x) => form.setFieldValue('default_due_days', x === '' ? null : Number(x))}
              />
              <div>
                <TextInput label="Email" {...form.getInputProps('email')} />
                <Checkbox mt={6} size="xs" label="Show email on invoices" {...form.getInputProps('show_email_on_invoice', { type: 'checkbox' })} />
              </div>
              <div>
                <TextInput label="Phone" {...form.getInputProps('phone')} />
                <Checkbox mt={6} size="xs" label="Show phone on invoices" {...form.getInputProps('show_phone_on_invoice', { type: 'checkbox' })} />
              </div>
            </SimpleGrid>
            <Textarea label="Private notes" description="Only you see these" autosize minRows={2} mt="sm" {...form.getInputProps('notes')} />

            <Text size="sm" fw={500} mt="lg" mb={6}>Custom fields</Text>
            <Stack gap="xs">
              {v.custom_fields.map((_, i) => (
                <Group key={i} gap="xs" wrap="nowrap">
                  <TextInput placeholder="Label, e.g. Vendor code" style={{ flex: 1 }} aria-label="Custom field label" {...form.getInputProps(`custom_fields.${i}.label`)} />
                  <TextInput placeholder="Value" style={{ flex: 1 }} aria-label="Custom field value" {...form.getInputProps(`custom_fields.${i}.value`)} />
                  <ActionIcon variant="subtle" color="gray" onClick={() => form.removeListItem('custom_fields', i)} aria-label="Remove field">
                    <IconTrash size={16} />
                  </ActionIcon>
                </Group>
              ))}
              <Button
                variant="light"
                size="xs"
                w="fit-content"
                leftSection={<IconPlus size={14} />}
                onClick={() => form.insertListItem('custom_fields', { label: '', value: '' })}
              >
                Add custom field
              </Button>
            </Stack>
          </Section>

          <Group justify="flex-end" gap="sm">
            <Button variant="default" component={Link} to="/clients">Cancel</Button>
            <Button type="submit" loading={save.isPending}>{editing ? 'Save changes' : 'Add client'}</Button>
          </Group>
        </Stack>
      </form>
    </div>
  );
}

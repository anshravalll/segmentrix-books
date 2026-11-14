import { Avatar, Badge, Group, Stack, Text, Title } from '@mantine/core';
import type { ReactNode } from 'react';

import type { InvoiceStatus } from '../api';
import { initials } from '../lib/format';

const STATUS: Record<InvoiceStatus, { label: string; color: string }> = {
  unpaid: { label: 'Unpaid', color: '#8a4f00' },
  partial: { label: 'Part paid', color: '#104cba' },
  paid: { label: 'Paid', color: '#18794e' },
  overdue: { label: 'Overdue', color: '#b42318' },
  cancelled: { label: 'Cancelled', color: '#56607c' },
  open: { label: 'Open', color: '#3a4888' },
  converted: { label: 'Invoiced', color: '#18794e' },
};

export function StatusBadge({ status }: { status: InvoiceStatus }) {
  const s = STATUS[status];
  return (
    <Badge variant="light" color={s.color} radius="sm" tt="none" fw={500} size="md" style={{ flex: 'none' }} styles={{ label: { overflow: 'visible' } }}>
      {s.label}
    </Badge>
  );
}

export function ClientAvatar({ name, logo, size = 36 }: { name: string; logo?: string | null; size?: number }) {
  return (
    <Avatar
      src={logo || undefined}
      size={size}
      radius="sm"
      color="night.8"
      variant="filled"
      styles={{ placeholder: { fontWeight: 600, fontSize: size * 0.45 } }}
    >
      {initials(name)}
    </Avatar>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <Group justify="space-between" align="flex-end" mb="lg" wrap="wrap" gap="sm">
      <Stack gap={4}>
        <Title order={1} c="night.8">
          {title}
        </Title>
        {subtitle && (
          <Text c="dimmed" size="sm">
            {subtitle}
          </Text>
        )}
      </Stack>
      {actions && <Group gap="sm">{actions}</Group>}
    </Group>
  );
}

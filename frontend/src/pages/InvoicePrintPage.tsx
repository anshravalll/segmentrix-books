import { Button, Group, Loader, Text } from '@mantine/core';
import { IconPrinter } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';

import { api } from '../api';
import { docFromInvoice } from '../components/InvoiceDocument';
import { SheetPreview } from '../components/SheetPreview';

/** Bare page with only the sheet: the browser's print dialog saves it as a PDF. */
export function InvoicePrintPage() {
  const id = Number(useParams().id);
  const [params] = useSearchParams();
  const q = useQuery({ queryKey: ['invoice', id], queryFn: () => api.invoice(id) });

  useEffect(() => {
    if (!q.data) return;
    const name = q.data.number.replace(/\//g, '_');
    document.title = `${q.data.client_name.split(' ')[0]}_${name}`;
    if (params.get('auto') !== '0') {
      const t = setTimeout(() => window.print(), 400);
      return () => clearTimeout(t);
    }
  }, [q.data, params]);

  if (!q.data) {
    return (
      <Group justify="center" py={80}>
        <Loader />
      </Group>
    );
  }

  return (
    <div className="print-root" style={{ padding: '24px 0 48px' }}>
      <Group justify="center" mb="md" px="md" className="no-print" gap="sm">
        <Text size="sm" c="dimmed">
          Choose “Save as PDF” as the printer to download it.
        </Text>
        <Button size="xs" leftSection={<IconPrinter size={14} />} onClick={() => window.print()}>
          Print or save PDF
        </Button>
      </Group>
      {/* Scaled to fit narrow screens; printing resets the zoom so the PDF is always full size. */}
      <div className="sx-print-sheet">
        <SheetPreview doc={docFromInvoice(q.data)} />
      </div>
    </div>
  );
}

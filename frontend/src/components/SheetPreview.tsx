import { useCallback, useEffect, useRef, useState } from 'react';

import { InvoiceDocument, type DocView } from './InvoiceDocument';

const SHEET_WIDTH = 794;

/** The A4 sheet scaled to fit whatever column it sits in. */
export function SheetPreview({ doc }: { doc: DocView }) {
  const [width, setWidth] = useState(0);
  const observer = useRef<ResizeObserver | null>(null);

  const ref = useCallback((el: HTMLDivElement | null) => {
    observer.current?.disconnect();
    if (!el) return;
    observer.current = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.current.observe(el);
  }, []);

  useEffect(() => () => observer.current?.disconnect(), []);

  const scale = width ? Math.min(1, width / SHEET_WIDTH) : 0;
  return (
    <div ref={ref}>
      <div style={{ zoom: scale || 0.01, visibility: scale ? 'visible' : 'hidden' }}>
        <InvoiceDocument doc={doc} />
      </div>
    </div>
  );
}

import { useCallback, useRef, useState } from 'react';

import { InvoiceDocument, type DocView } from './InvoiceDocument';

const SHEET_WIDTH = 816; // 612pt, the width of the sheet (US Legal, like the Refrens PDF)

/** The A4 sheet scaled to fit whatever column it sits in. */
export function SheetPreview({ doc }: { doc: DocView }) {
  const [width, setWidth] = useState(0);
  const observer = useRef<ResizeObserver | null>(null);

  // React calls this with null on unmount, which disconnects the observer. A separate
  // effect cleanup must not do it: StrictMode runs cleanups on mount in development and
  // that left the sheet unmeasured (zoom 0, hidden).
  const ref = useCallback((el: HTMLDivElement | null) => {
    observer.current?.disconnect();
    if (!el) return;
    observer.current = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.current.observe(el);
  }, []);

  const scale = width ? Math.min(1, width / SHEET_WIDTH) : 0;
  return (
    <div ref={ref}>
      <div className="sx-sheet-zoom" style={{ zoom: scale || 0.01, visibility: scale ? 'visible' : 'hidden' }}>
        <InvoiceDocument doc={doc} />
      </div>
    </div>
  );
}

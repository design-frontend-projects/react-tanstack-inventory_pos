import QRCode from 'qrcode'
import type {
  InvoiceBlock,
  OrderInvoiceDocument,
} from '#/server/restaurant/orders/invoice-render'

// Renders an OrderInvoiceDocument into a pop-up print window.
//
// Every block kind the builder can emit is handled here — `RENDERED_BLOCK_KINDS`
// is exported so a unit test can assert builder ⊆ renderer and the silent
// blank-receipt bug in the POS pairing (kv/line falling through to a default
// branch) can never come back.

export const RENDERED_BLOCK_KINDS = [
  'text',
  'divider',
  'kv',
  'line',
  'barcode',
  'qr',
  'spacer',
] as const

const PAPER_WIDTH_CSS: Record<OrderInvoiceDocument['paperWidth'], string> = {
  '58MM': '58mm',
  '80MM': '80mm',
  A4: '210mm',
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function renderBlock(
  block: InvoiceBlock,
  qrDataUrls: Map<string, string>,
): string {
  switch (block.kind) {
    case 'text': {
      const align = block.align ?? 'left'
      const cls =
        block.emphasis === 'large' ? 'lg' : block.emphasis === 'bold' ? 'b' : ''
      return `<div class="t ${cls}" style="text-align:${align}">${escapeHtml(block.value)}</div>`
    }
    case 'divider':
      return `<hr class="${block.style === 'solid' ? 'solid' : 'dashed'}" />`
    case 'kv': {
      const cls = block.emphasis === 'bold' ? 'b' : ''
      return `<div class="kv ${cls}"><span>${escapeHtml(block.label)}</span><span>${escapeHtml(block.value)}</span></div>`
    }
    case 'line': {
      const note = block.note
        ? `<div class="note">${escapeHtml(block.note)}</div>`
        : ''
      return `<div class="line"><div class="kv"><span>${escapeHtml(block.qty)} × ${escapeHtml(block.name)}</span><span>${escapeHtml(block.amount)}</span></div><div class="sub">@ ${escapeHtml(block.unitPrice)}</div>${note}</div>`
    }
    case 'barcode':
      // No barcode symbology on thermal invoices yet — print the value.
      return `<div class="t" style="text-align:center">${escapeHtml(block.value)}</div>`
    case 'qr': {
      const dataUrl = qrDataUrls.get(block.value)
      const label = block.label
        ? `<div class="sub" style="text-align:center">${escapeHtml(block.label)}</div>`
        : ''
      return dataUrl
        ? `<div style="text-align:center"><img src="${dataUrl}" alt="QR" width="140" height="140" /></div>${label}`
        : `<div class="t" style="text-align:center">${escapeHtml(block.value)}</div>${label}`
    }
    case 'spacer':
      return `<div style="height:${(block.size ?? 1) * 8}px"></div>`
  }
}

async function preRenderQrCodes(
  blocks: ReadonlyArray<InvoiceBlock>,
): Promise<Map<string, string>> {
  const map = new Map<string, string>()
  for (const block of blocks) {
    if (block.kind === 'qr' && !map.has(block.value)) {
      try {
        // Relative share URLs become absolute so the QR scans from paper.
        const target = block.value.startsWith('/')
          ? `${window.location.origin}${block.value}`
          : block.value
        map.set(
          block.value,
          await QRCode.toDataURL(target, { width: 280, margin: 1 }),
        )
      } catch {
        // QR render failure degrades to printing the raw URL.
      }
    }
  }
  return map
}

export function buildInvoiceHtml(
  document: OrderInvoiceDocument,
  qrDataUrls: Map<string, string>,
): string {
  const width = PAPER_WIDTH_CSS[document.paperWidth]
  const body = document.blocks
    .map((block) => renderBlock(block, qrDataUrls))
    .join('\n')
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(document.title)}</title>
<style>
  @page { size: ${width} auto; margin: 4mm; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { width: ${width}; font-family: 'Courier New', ui-monospace, monospace; font-size: 12px; color: #000; padding: 4px; }
  .t { line-height: 1.5; word-break: break-word; }
  .b { font-weight: 700; }
  .lg { font-size: 16px; font-weight: 700; line-height: 1.6; }
  .kv { display: flex; justify-content: space-between; gap: 8px; line-height: 1.6; }
  .kv span:last-child { text-align: right; white-space: nowrap; }
  .line { margin: 2px 0; }
  .sub { color: #333; font-size: 11px; padding-inline-start: 8px; }
  .note { color: #333; font-size: 11px; font-style: italic; padding-inline-start: 8px; }
  hr.dashed { border: 0; border-top: 1px dashed #000; margin: 6px 0; }
  hr.solid { border: 0; border-top: 1px solid #000; margin: 6px 0; }
  img { display: inline-block; }
</style>
</head>
<body>${body}<script>window.addEventListener('load', function () { window.focus(); window.print(); })</script></body>
</html>`
}

// Opens the print window. Throws a user-facing message when the pop-up is
// blocked — callers surface it and offer a reprint from the Orders tab.
export async function printInvoice(
  document: OrderInvoiceDocument,
): Promise<void> {
  const qrDataUrls = await preRenderQrCodes(document.blocks)
  const html = buildInvoiceHtml(document, qrDataUrls)
  const win = window.open('', '_blank', 'width=420,height=680')
  if (!win) {
    throw new Error(
      'The print window was blocked. Allow pop-ups for this site, or reprint from the Orders tab.',
    )
  }
  win.document.write(html)
  win.document.close()
}

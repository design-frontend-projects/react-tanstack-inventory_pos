'use client'

import { getAccessToken } from '#/features/auth/browser-auth'
import { getPosReceiptServerFn } from '#/features/pos/report-server-functions'

// Renders the server-built receipt document into a print window.
//
// The server decides WHAT the receipt says (template, tax breakdown, QR payload);
// this only decides how it looks on paper. Splitting it that way means a fiscal
// or template change never requires a client release, and the same document can
// later drive an ESC/POS driver without touching the renderer.

interface ReceiptBlock {
  kind: string
  value?: string
  align?: string
  emphasis?: string
  label?: string
  amount?: string
  columns?: Array<string>
  rows?: Array<Array<string>>
}

interface ReceiptDocument {
  paperWidth: '58MM' | '80MM' | 'A4'
  title: string
  blocks: Array<ReceiptBlock>
}

const PAPER_WIDTH_MM: Record<string, string> = {
  '58MM': '58mm',
  '80MM': '80mm',
  A4: '210mm',
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function renderBlock(block: ReceiptBlock): string {
  const align = block.align ?? 'left'
  const weight =
    block.emphasis === 'large' ? 'font-size:15px;font-weight:700' : ''
  const bold = block.emphasis === 'bold' ? 'font-weight:700' : ''

  switch (block.kind) {
    case 'divider':
      return '<hr />'
    case 'spacer':
      return '<div style="height:6px"></div>'
    case 'keyValue':
      return `<div class="kv"><span>${escapeHtml(block.label ?? '')}</span><span style="${bold}">${escapeHtml(block.amount ?? block.value ?? '')}</span></div>`
    case 'table': {
      const head = (block.columns ?? [])
        .map((column) => `<th>${escapeHtml(column)}</th>`)
        .join('')
      const body = (block.rows ?? [])
        .map(
          (row) =>
            `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`,
        )
        .join('')
      return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`
    }
    case 'barcode':
    case 'qr':
      // Rendered as text; a dedicated symbology renderer can replace this
      // without changing the document contract.
      return `<div class="code" style="text-align:${align}">${escapeHtml(block.value ?? '')}</div>`
    case 'text':
    default:
      return `<div style="text-align:${align};${weight}${bold}">${escapeHtml(block.value ?? '')}</div>`
  }
}

function renderDocument(doc: ReceiptDocument): string {
  const width = PAPER_WIDTH_MM[doc.paperWidth] ?? '80mm'

  return `<!doctype html>
<html><head><meta charset="utf-8" />
<title>${escapeHtml(doc.title)}</title>
<style>
  @page { size: ${width} auto; margin: 4mm; }
  body { width: ${width}; margin: 0; font-family: ui-monospace, "SFMono-Regular", Menlo, monospace; font-size: 12px; color: #000; }
  hr { border: none; border-top: 1px dashed #000; margin: 6px 0; }
  .kv { display: flex; justify-content: space-between; gap: 8px; }
  .code { margin: 8px 0; letter-spacing: 2px; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-weight: 600; border-bottom: 1px solid #000; }
  td { vertical-align: top; padding: 1px 0; }
  td:last-child, th:last-child { text-align: right; }
</style></head>
<body>${doc.blocks.map(renderBlock).join('')}</body></html>`
}

export async function printReceipt(input: {
  tenantId: string
  saleId: string
  isReprint?: boolean
  templateCode?: string | null
}): Promise<void> {
  const accessToken = await getAccessToken()
  if (!accessToken) {
    throw new Error('Your session has expired. Sign in again.')
  }

  const doc = (await getPosReceiptServerFn({
    data: {
      accessToken,
      tenantId: input.tenantId,
      saleId: input.saleId,
      isReprint: input.isReprint ?? false,
      templateCode: input.templateCode ?? null,
    },
  })) as ReceiptDocument

  // A blocked pop-up must not look like a failed sale — the sale is already
  // committed by this point, so this reports a printing problem, nothing more.
  const printWindow = window.open('', '_blank', 'width=380,height=640')
  if (!printWindow) {
    throw new Error(
      'The receipt could not open. Allow pop-ups for this site, then reprint from Orders.',
    )
  }

  printWindow.document.write(renderDocument(doc))
  printWindow.document.close()
  printWindow.focus()
  printWindow.print()
}

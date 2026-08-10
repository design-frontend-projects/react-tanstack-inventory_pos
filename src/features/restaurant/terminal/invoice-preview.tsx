'use client'

import * as React from 'react'
import QRCode from 'qrcode'
import type {
  InvoiceBlock,
  OrderInvoiceDocument,
} from '#/server/restaurant/orders/invoice-render'
import { cn } from '#/lib/utils'

// React renderer for the invoice block document — the on-screen twin of
// invoice-print.ts. Used by the terminal's invoice dialog and the public
// /receipt/$token page, so it must stay dependency-light and render every
// block kind the builder emits.

function QrImage({ value, label }: { value: string; label?: string | null }) {
  const [dataUrl, setDataUrl] = React.useState<string | null>(null)

  React.useEffect(() => {
    let cancelled = false
    const target = value.startsWith('/')
      ? `${window.location.origin}${value}`
      : value
    QRCode.toDataURL(target, { width: 220, margin: 1 })
      .then((url) => {
        if (!cancelled) setDataUrl(url)
      })
      .catch(() => {
        if (!cancelled) setDataUrl(null)
      })
    return () => {
      cancelled = true
    }
  }, [value])

  return (
    <div className="flex flex-col items-center gap-1 py-2">
      {dataUrl ? (
        <img src={dataUrl} alt="QR code" className="size-36" />
      ) : (
        <span className="break-all text-xs">{value}</span>
      )}
      {label ? (
        <span className="text-xs text-muted-foreground">{label}</span>
      ) : null}
    </div>
  )
}

function Block({ block }: { block: InvoiceBlock }) {
  switch (block.kind) {
    case 'text':
      return (
        <div
          className={cn(
            'leading-relaxed break-words',
            block.align === 'center' && 'text-center',
            block.align === 'right' && 'text-end',
            block.emphasis === 'bold' && 'font-semibold',
            block.emphasis === 'large' && 'text-base font-bold',
          )}
        >
          {block.value}
        </div>
      )
    case 'divider':
      return (
        <hr
          className={cn(
            'my-1.5 border-0 border-t border-foreground/60',
            block.style !== 'solid' && 'border-dashed',
          )}
        />
      )
    case 'kv':
      return (
        <div
          className={cn(
            'flex justify-between gap-2 leading-relaxed',
            block.emphasis === 'bold' && 'font-semibold',
          )}
        >
          <span className="break-words">{block.label}</span>
          <span className="whitespace-nowrap text-end">{block.value}</span>
        </div>
      )
    case 'line':
      return (
        <div className="my-0.5">
          <div className="flex justify-between gap-2">
            <span className="break-words">
              {block.qty} × {block.name}
            </span>
            <span className="whitespace-nowrap">{block.amount}</span>
          </div>
          <div className="ps-2 text-xs text-muted-foreground">
            @ {block.unitPrice}
          </div>
          {block.note ? (
            <div className="ps-2 text-xs italic text-muted-foreground">
              {block.note}
            </div>
          ) : null}
        </div>
      )
    case 'barcode':
      return <div className="text-center text-xs">{block.value}</div>
    case 'qr':
      return <QrImage value={block.value} label={block.label} />
    case 'spacer':
      return <div style={{ height: (block.size ?? 1) * 8 }} />
  }
}

export function InvoicePreview({
  document,
  className,
}: {
  document: OrderInvoiceDocument
  className?: string
}) {
  return (
    <div
      className={cn(
        'mx-auto w-full max-w-xs rounded-xl border border-border bg-card p-4 font-mono text-sm shadow-sm',
        className,
      )}
      dir="ltr"
    >
      {document.blocks.map((block, index) => (
        <Block key={index} block={block} />
      ))}
    </div>
  )
}

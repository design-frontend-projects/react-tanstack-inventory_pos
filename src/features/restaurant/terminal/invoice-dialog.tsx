'use client'

import * as React from 'react'
import { Copy, Leaf, Printer } from 'lucide-react'
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { InvoicePreview } from '#/features/restaurant/terminal/invoice-preview'
import { printInvoice } from '#/features/restaurant/terminal/invoice-print'
import {
  useOrderInvoice,
  useTerminalMutations,
} from '#/features/restaurant/terminal/use-terminal'
import { errorMessage } from '#/features/restaurant/shared/format'

// Post-payment invoice: professional preview plus the two exits — Print, or
// Go green (paperless QR the guest scans; nothing hits the printer).

export function InvoiceDialog({
  open,
  onOpenChange,
  orderId,
  isReprint = false,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  orderId: string | null
  isReprint?: boolean
}) {
  const invoiceQuery = useOrderInvoice(open ? orderId : null, isReprint)
  const { markPaperless, recordPrint } = useTerminalMutations()
  const [error, setError] = React.useState<string | null>(null)
  const [copied, setCopied] = React.useState(false)

  React.useEffect(() => {
    if (open) {
      setError(null)
      setCopied(false)
    }
  }, [open])

  const document = invoiceQuery.data
  const shareUrl = document?.shareUrl
    ? `${window.location.origin}${document.shareUrl}`
    : null

  const handlePrint = async () => {
    if (!document || !orderId) {
      return
    }
    setError(null)
    try {
      await printInvoice(document)
      recordPrint.mutate({ orderId })
    } catch (printError: unknown) {
      setError(errorMessage(printError))
    }
  }

  const handleGoGreen = async () => {
    if (!orderId) {
      return
    }
    setError(null)
    try {
      await markPaperless.mutateAsync({ orderId })
      // The invoice refetches through invalidation and re-renders with the QR.
    } catch (greenError: unknown) {
      setError(errorMessage(greenError))
    }
  }

  const handleCopy = async () => {
    if (!shareUrl) {
      return
    }
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('Could not copy the link — copy it from the QR label instead.')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isReprint ? 'Reprint invoice' : 'Invoice'}</DialogTitle>
          <DialogDescription>
            Print a paper copy, or go green — the guest scans a QR for their
            digital receipt and no paper is used.
          </DialogDescription>
        </DialogHeader>

        {invoiceQuery.isLoading || !document ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            Building invoice…
          </p>
        ) : (
          <InvoicePreview document={document} />
        )}

        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {copied ? (
          <p className="text-sm text-emerald-600 dark:text-emerald-400">
            Link copied — share it with the guest.
          </p>
        ) : null}

        <DialogFooter className="flex-wrap gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          {shareUrl ? (
            <Button variant="outline" onClick={handleCopy}>
              <Copy data-icon="inline-start" /> Copy link
            </Button>
          ) : (
            <Button
              variant="outline"
              onClick={handleGoGreen}
              disabled={markPaperless.isPending || !document}
              className="border-emerald-400/60 text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300"
            >
              <Leaf data-icon="inline-start" /> Go green
            </Button>
          )}
          <Button onClick={handlePrint} disabled={!document}>
            <Printer data-icon="inline-start" /> Print
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

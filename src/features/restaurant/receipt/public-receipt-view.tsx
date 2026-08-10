'use client'

import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import { Leaf, Printer } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { getPublicReceiptServerFn } from '#/features/restaurant/receipt/public-receipt-server-functions'
import { InvoicePreview } from '#/features/restaurant/terminal/invoice-preview'
import { printInvoice } from '#/features/restaurant/terminal/invoice-print'

// The guest-facing digital receipt behind /receipt/$token — no app chrome, no
// session, no auth hooks. Renders whatever the token resolves to, or a calm
// not-found state. Never expose why a token failed.

export function PublicReceiptView({ token }: { token: string }) {
  const receiptQuery = useQuery({
    queryKey: ['public-receipt', token],
    retry: false,
    queryFn: async () => getPublicReceiptServerFn({ data: { token } }),
  })

  const document = receiptQuery.data

  return (
    <main className="min-h-dvh bg-muted/30 px-4 py-8">
      <div className="mx-auto flex w-full max-w-md flex-col items-center gap-4">
        <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
          <Leaf className="size-5" />
          <span className="text-sm font-semibold">
            Digital receipt — no paper used
          </span>
        </div>

        {receiptQuery.isLoading ? (
          <p className="py-16 text-center text-sm text-muted-foreground">
            Loading your receipt…
          </p>
        ) : !document ? (
          <div className="py-16 text-center">
            <p className="text-lg font-semibold">Receipt not found</p>
            <p className="mt-1 text-sm text-muted-foreground">
              This link is invalid or has expired. Please ask the restaurant for
              a new copy.
            </p>
          </div>
        ) : (
          <>
            <InvoicePreview document={document} className="w-full" />
            <Button
              variant="outline"
              onClick={() => {
                void printInvoice(document).catch(() => {
                  // Pop-up blocked — the on-screen copy is still right here.
                })
              }}
            >
              <Printer data-icon="inline-start" /> Print a copy
            </Button>
          </>
        )}
      </div>
    </main>
  )
}

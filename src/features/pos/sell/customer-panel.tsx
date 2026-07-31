'use client'

import * as React from 'react'
import { usePosCustomerSearch } from '#/features/pos/sell/use-sell-data'
import { formatMoney } from '#/features/pos/shared/format'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Label } from '#/features/pos/shared/field-label'
import type { CartCustomer } from '#/features/pos/sell/pos-cart-store'

// Attaching a customer to the basket.
//
// Worth doing even for a cash sale: the customer's price list, loyalty balance
// and credit terms all hang off this, and the server re-resolves pricing the
// moment one is attached. Search is debounced and needs two characters, because
// a till with 40,000 customers should not query on every keystroke.

interface CustomerResult {
  id: string
  code: string
  name: string
  phone: string | null
  email: string | null
  priceListId: string | null
  creditLimit: string | null
  loyaltyPoints: number
}

interface CustomerPanelProps {
  open: boolean
  currencyCode: string
  onClose: () => void
  onSelect: (customer: CartCustomer | null) => void
}

export function CustomerPanel({
  open,
  currencyCode,
  onClose,
  onSelect,
}: CustomerPanelProps) {
  const [term, setTerm] = React.useState('')
  const [debounced, setDebounced] = React.useState('')
  const inputRef = React.useRef<HTMLInputElement | null>(null)

  React.useEffect(() => {
    if (open) {
      setTerm('')
      setDebounced('')
      window.setTimeout(() => inputRef.current?.focus(), 50)
    }
  }, [open])

  React.useEffect(() => {
    const handle = window.setTimeout(() => setDebounced(term), 250)
    return () => window.clearTimeout(handle)
  }, [term])

  const results = usePosCustomerSearch(debounced)
  const rows = (results.data ?? []) as Array<CustomerResult>

  function choose(customer: CustomerResult) {
    onSelect({
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      priceListId: customer.priceListId,
    })
    onClose()
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Attach a customer</DialogTitle>
          <DialogDescription>
            Their price list, loyalty and credit terms apply to this sale.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="customer-search">Search</Label>
            <Input
              id="customer-search"
              ref={inputRef}
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              placeholder="Name, phone, email or code"
              className="h-12 text-base"
            />
          </div>

          <div className="max-h-80 space-y-2 overflow-y-auto">
            {debounced.trim().length < 2 && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Type at least two characters to search.
              </p>
            )}

            {debounced.trim().length >= 2 && results.isLoading && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Searching…
              </p>
            )}

            {debounced.trim().length >= 2 &&
              !results.isLoading &&
              rows.length === 0 && (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No customer matches “{debounced}”.
                </p>
              )}

            {rows.map((customer) => (
              <button
                key={customer.id}
                type="button"
                onClick={() => choose(customer)}
                className="flex w-full items-center justify-between rounded-xl border border-border px-4 py-3 text-start hover:border-primary"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {customer.name}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {[customer.phone, customer.code]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <div className="text-end text-xs">
                  {customer.loyaltyPoints > 0 && (
                    <p className="font-medium">{customer.loyaltyPoints} pts</p>
                  )}
                  {customer.creditLimit && (
                    <p className="text-muted-foreground">
                      Credit {formatMoney(customer.creditLimit, currencyCode)}
                    </p>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="flex justify-between gap-2">
          <Button
            variant="ghost"
            onClick={() => {
              onSelect(null)
              onClose()
            }}
          >
            Clear customer
          </Button>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

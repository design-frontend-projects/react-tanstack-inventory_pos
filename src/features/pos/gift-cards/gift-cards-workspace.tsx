'use client'

import * as React from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { getAccessToken } from '#/features/auth/browser-auth'
import { usePermissions } from '#/features/auth/use-permissions'
import {
  getPosStoreCreditServerFn,
  issuePosStoreCreditServerFn,
  listPosStoreCreditHistoryServerFn,
} from '#/features/pos/config-server-functions'
import {
  POS_KEYS,
  usePosQuery,
  usePosTenantId,
} from '#/features/pos/shared/use-pos-query'
import { usePosCustomerSearch } from '#/features/pos/sell/use-sell-data'
import { errorMessage, formatMoney } from '#/features/pos/shared/format'
import {
  WorkspaceEmptyState,
  WorkspacePage,
  WorkspacePanel,
} from '#/components/layout/workspace-page'
import { DataTable } from '#/components/data/data-table'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Label } from '#/features/pos/shared/field-label'
import type { DataTableColumn } from '#/components/data/data-table'

// Stored value: gift cards and store credit.
//
// Both are liabilities rather than revenue — money the business already holds
// and owes back in goods — which is why issuing one is a ledger entry rather
// than a sale, and why the balance lives in one place instead of being inferred
// from transactions.

interface WalletEntry {
  id: string
  kind: string
  amount: string
  balanceAfter: string | null
  reference: string | null
  createdAt: string | Date
}

export function PosGiftCardsWorkspace() {
  const tenantId = usePosTenantId()
  const { can } = usePermissions()
  const queryClient = useQueryClient()

  const [search, setSearch] = React.useState('')
  const [debounced, setDebounced] = React.useState('')
  const [customerId, setCustomerId] = React.useState<string | null>(null)
  const [customerName, setCustomerName] = React.useState<string | null>(null)
  const [amount, setAmount] = React.useState('')
  const [note, setNote] = React.useState('')
  const [banner, setBanner] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    const handle = window.setTimeout(() => setDebounced(search), 250)
    return () => window.clearTimeout(handle)
  }, [search])

  const customers = usePosCustomerSearch(debounced)

  const balance = usePosQuery(
    [POS_KEYS.storeCredit, customerId],
    getPosStoreCreditServerFn,
    { customerId: customerId as string },
    { enabled: Boolean(customerId) },
  )

  const history = usePosQuery(
    [POS_KEYS.storeCredit, 'history', customerId],
    listPosStoreCreditHistoryServerFn,
    { customerId: customerId as string },
    { enabled: Boolean(customerId) },
  )

  const entries = (history.data ?? []) as Array<WalletEntry>

  const columns: Array<DataTableColumn<WalletEntry>> = [
    { id: 'kind', header: 'Movement', cell: (row) => row.kind },
    {
      id: 'amount',
      header: 'Amount',
      align: 'end',
      cell: (row) => formatMoney(row.amount, 'EGP'),
      sortValue: (row) => Number(row.amount),
    },
    {
      id: 'balance',
      header: 'Balance after',
      align: 'end',
      cell: (row) =>
        row.balanceAfter ? formatMoney(row.balanceAfter, 'EGP') : '—',
    },
    {
      id: 'reference',
      header: 'Reference',
      cell: (row) => row.reference ?? '—',
    },
    {
      id: 'when',
      header: 'When',
      cell: (row) => new Date(row.createdAt).toLocaleString(),
      sortValue: (row) => new Date(row.createdAt).getTime(),
    },
  ]

  async function issue() {
    if (!tenantId || !customerId || Number(amount) <= 0) {
      return
    }
    const accessToken = await getAccessToken()
    if (!accessToken) {
      setBanner('Your session has expired. Sign in again.')
      return
    }

    setBusy(true)
    setBanner(null)
    try {
      await issuePosStoreCreditServerFn({
        data: {
          accessToken,
          tenantId,
          input: {
            customerId,
            amount: String(Number(amount).toFixed(2)),
            note: note || null,
          },
        },
      })
      setAmount('')
      setNote('')
      setBanner('Store credit issued.')
      void queryClient.invalidateQueries({
        queryKey: ['pos', POS_KEYS.storeCredit],
      })
    } catch (cause) {
      setBanner(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <WorkspacePage
      eyebrow="Point of sale"
      title="Gift cards and store credit"
      description="Stored value held on behalf of customers, and how it has moved."
      metrics={[
        {
          label: 'Selected balance',
          value: customerId
            ? formatMoney(balance.data?.walletBalance ?? 0, 'EGP')
            : '—',
          hint: customerName ?? 'No customer selected',
          tone: 'red' as const,
        },
        {
          label: 'Movements',
          value: String(entries.length),
          hint: 'On this account',
        },
      ]}
    >
      {banner && (
        <div className="ops-panel rounded-xl px-4 py-3 text-sm">{banner}</div>
      )}

      <WorkspacePanel
        eyebrow="Account"
        title="Find a customer"
        description="Store credit is held against a customer record."
      >
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Name, phone or code"
          className="h-11"
        />

        <div className="mt-3 max-h-64 space-y-2 overflow-y-auto">
          {debounced.trim().length < 2 && (
            <p className="py-4 text-sm text-muted-foreground">
              Type at least two characters to search.
            </p>
          )}
          {(customers.data ?? []).map((customer) => (
            <button
              key={customer.id}
              type="button"
              onClick={() => {
                setCustomerId(customer.id)
                setCustomerName(customer.name)
              }}
              className={`flex w-full items-center justify-between rounded-lg border px-4 py-2 text-start text-sm ${
                customerId === customer.id
                  ? 'border-primary bg-primary/[0.05]'
                  : 'border-border'
              }`}
            >
              <span>{customer.name}</span>
              <span className="text-xs text-muted-foreground">
                {customer.phone ?? customer.code}
              </span>
            </button>
          ))}
        </div>
      </WorkspacePanel>

      {customerId && can(['pos.gift_card_manage']) && (
        <WorkspacePanel
          eyebrow="Issue"
          title="Add store credit"
          description="Recorded as a liability, redeemable as a tender at the till."
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="credit-amount">Amount</Label>
              <Input
                id="credit-amount"
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                className="h-11"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="credit-note">Reason</Label>
              <Input
                id="credit-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                className="h-11"
                placeholder="Goodwill, returned goods…"
              />
            </div>
          </div>

          <Button
            className="mt-4"
            disabled={busy || Number(amount) <= 0}
            onClick={() => void issue()}
          >
            {busy ? 'Issuing…' : 'Issue credit'}
          </Button>
        </WorkspacePanel>
      )}

      <WorkspacePanel
        eyebrow="Ledger"
        title="Movement history"
        description="Every credit and redemption on the selected account."
      >
        {!customerId ? (
          <WorkspaceEmptyState
            title="No customer selected"
            description="Search for a customer to see their stored value."
          />
        ) : (
          <DataTable
            rows={entries}
            columns={columns}
            rowKey={(row) => row.id}
            isLoading={history.isLoading}
            emptyTitle="No movements"
            emptyDescription="This account has never held store credit."
            exportFileName="pos-store-credit"
            pageSize={25}
          />
        )}
      </WorkspacePanel>
    </WorkspacePage>
  )
}

'use client'

import * as React from 'react'
import { listPosPromotionsServerFn } from '#/features/pos/promotion-server-functions'
import { POS_KEYS, usePosQuery } from '#/features/pos/shared/use-pos-query'
import { formatMoney } from '#/features/pos/shared/format'
import {
  WorkspaceEmptyState,
  WorkspacePage,
  WorkspacePanel,
} from '#/components/layout/workspace-page'
import { DataTable } from '#/components/data/data-table'
import { Button } from '#/components/ui/button'
import type { DataTableColumn } from '#/components/data/data-table'

// Promotions the till will apply.
//
// The rules themselves live in the shared pricing engine, which the restaurant
// module uses too — this screen is a retail-scoped view of the same catalogue
// rather than a second promotion system. Evaluation always happens server-side
// during `priceCart`, so what is listed here is what a basket will actually get.

interface PromotionRow {
  id: string
  code: string | null
  name: string
  kind: string
  scope: string
  priority: number
  isActive: boolean
  startsAt: string | Date | null
  endsAt: string | Date | null
  discountValue: string | null
  requiresCoupon: boolean
  usageCount: number
}

export function PosPromotionsWorkspace() {
  const [showInactive, setShowInactive] = React.useState(false)

  const promotions = usePosQuery(
    [POS_KEYS.promotions, showInactive],
    listPosPromotionsServerFn,
    { includeInactive: showInactive },
    { staleTimeMs: 60_000 },
  )

  const rows = (promotions.data ?? []) as Array<PromotionRow>
  const now = Date.now()

  const live = rows.filter(
    (row) =>
      row.isActive &&
      (!row.startsAt || new Date(row.startsAt).getTime() <= now) &&
      (!row.endsAt || new Date(row.endsAt).getTime() >= now),
  )

  const columns: Array<DataTableColumn<PromotionRow>> = [
    { id: 'name', header: 'Promotion', cell: (row) => row.name },
    {
      id: 'code',
      header: 'Coupon',
      cell: (row) =>
        row.requiresCoupon ? (row.code ?? 'Required') : 'Automatic',
    },
    { id: 'kind', header: 'Type', cell: (row) => row.kind },
    {
      id: 'value',
      header: 'Value',
      align: 'end',
      cell: (row) =>
        row.discountValue ? formatMoney(row.discountValue, 'EGP') : '—',
    },
    {
      id: 'window',
      header: 'Runs',
      cell: (row) =>
        [
          row.startsAt ? new Date(row.startsAt).toLocaleDateString() : 'Always',
          row.endsAt ? new Date(row.endsAt).toLocaleDateString() : 'ongoing',
        ].join(' → '),
    },
    {
      id: 'priority',
      header: 'Priority',
      align: 'end',
      cell: (row) => String(row.priority),
      sortValue: (row) => row.priority,
    },
    {
      id: 'used',
      header: 'Used',
      align: 'end',
      cell: (row) => String(row.usageCount),
      sortValue: (row) => row.usageCount,
    },
  ]

  return (
    <WorkspacePage
      eyebrow="Point of sale"
      title="Promotions"
      description="Offers the till applies automatically, and the coupons it accepts."
      metrics={[
        {
          label: 'Live now',
          value: String(live.length),
          hint: 'Active and in date',
          tone: 'red' as const,
        },
        {
          label: 'Defined',
          value: String(rows.length),
          hint: showInactive ? 'Including inactive' : 'Active only',
        },
        {
          label: 'Coupon-gated',
          value: String(rows.filter((row) => row.requiresCoupon).length),
          hint: 'Need a code at the till',
        },
      ]}
      actions={
        <Button
          size="sm"
          variant={showInactive ? 'default' : 'outline'}
          onClick={() => setShowInactive((value) => !value)}
        >
          {showInactive ? 'Hiding nothing' : 'Show inactive'}
        </Button>
      }
    >
      <WorkspacePanel
        eyebrow="Catalogue"
        title="Promotions"
        description="Evaluated server-side at checkout — the best applicable offer wins."
      >
        {rows.length === 0 && !promotions.isLoading ? (
          <WorkspaceEmptyState
            title="No promotions"
            description="Baskets price at their list price until an offer is defined."
          />
        ) : (
          <DataTable
            rows={rows}
            columns={columns}
            rowKey={(row) => row.id}
            isLoading={promotions.isLoading}
            emptyTitle="No promotions"
            emptyDescription="Nothing matches this filter."
            exportFileName="pos-promotions"
            pageSize={25}
          />
        )}
      </WorkspacePanel>
    </WorkspacePage>
  )
}

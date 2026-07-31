'use client'

import * as React from 'react'
import { usePermissions } from '#/features/auth/use-permissions'
import {
  listPosRegistersServerFn,
  listPosStoreProfilesServerFn,
} from '#/features/pos/config-server-functions'
import { POS_KEYS, usePosQuery } from '#/features/pos/shared/use-pos-query'
import {
  WorkspaceEmptyState,
  WorkspacePage,
  WorkspacePanel,
} from '#/components/layout/workspace-page'
import { DataTable } from '#/components/data/data-table'
import { Button } from '#/components/ui/button'
import type { DataTableColumn } from '#/components/data/data-table'

// Tills and the stores they belong to.
//
// A register binds a physical till to a warehouse (its stock source) and
// optionally a price list, and may carry a whitelisted subset of the tenant's
// POS settings as overrides. The store profile is what turns a warehouse into a
// legal selling entity — tax registration, address, receipt header — without
// inventing a second "store" concept alongside the warehouse.

interface RegisterRow {
  id: string
  code: string
  name: string
  warehouseId: string
  locationId: string | null
  defaultPriceListId: string | null
  status: string
  isActive: boolean
}

interface StoreProfileRow {
  id: string
  warehouseId: string
  legalName: string
  taxRegistrationNo: string | null
  phone: string | null
  currencyCode: string
}

type Tab = 'registers' | 'stores'

export function PosRegistersWorkspace() {
  const { can } = usePermissions()
  const [tab, setTab] = React.useState<Tab>('registers')
  const [includeInactive, setIncludeInactive] = React.useState(false)

  const registers = usePosQuery(
    [POS_KEYS.registers, includeInactive],
    listPosRegistersServerFn,
    { includeInactive },
    { staleTimeMs: 60_000 },
  )

  const storeProfiles = usePosQuery(
    [POS_KEYS.storeProfiles],
    listPosStoreProfilesServerFn,
    undefined,
    { staleTimeMs: 5 * 60 * 1000 },
  )

  const registerRows = (registers.data ?? []) as Array<RegisterRow>
  const storeRows = (storeProfiles.data ?? []) as Array<StoreProfileRow>

  const registerColumns: Array<DataTableColumn<RegisterRow>> = [
    { id: 'code', header: 'Code', cell: (row) => row.code },
    { id: 'name', header: 'Register', cell: (row) => row.name },
    {
      id: 'warehouse',
      header: 'Sells from',
      cell: (row) => row.warehouseId,
    },
    {
      id: 'priceList',
      header: 'Price list',
      cell: (row) => row.defaultPriceListId ?? 'Tenant default',
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => (row.isActive ? row.status : 'Retired'),
    },
  ]

  const storeColumns: Array<DataTableColumn<StoreProfileRow>> = [
    { id: 'legalName', header: 'Legal name', cell: (row) => row.legalName },
    { id: 'warehouse', header: 'Warehouse', cell: (row) => row.warehouseId },
    {
      id: 'tax',
      header: 'Tax registration',
      cell: (row) => row.taxRegistrationNo ?? '—',
    },
    { id: 'currency', header: 'Currency', cell: (row) => row.currencyCode },
  ]

  return (
    <WorkspacePage
      eyebrow="Point of sale"
      title="Registers and stores"
      description="Tills, the stock they sell from, and the legal identity on their receipts."
      metrics={[
        {
          label: 'Registers',
          value: String(registerRows.filter((row) => row.isActive).length),
          hint: 'Active tills',
          tone: 'red' as const,
        },
        {
          label: 'Store profiles',
          value: String(storeRows.length),
          hint: 'Warehouses set up to sell',
        },
      ]}
      actions={
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={tab === 'registers' ? 'default' : 'outline'}
            onClick={() => setTab('registers')}
          >
            Registers
          </Button>
          <Button
            size="sm"
            variant={tab === 'stores' ? 'default' : 'outline'}
            onClick={() => setTab('stores')}
          >
            Store profiles
          </Button>
        </div>
      }
    >
      {tab === 'registers' && (
        <WorkspacePanel
          eyebrow="Tills"
          title="Registers"
          description="Each till may override a whitelisted subset of POS settings."
        >
          <label className="mb-3 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={includeInactive}
              onChange={(event) => setIncludeInactive(event.target.checked)}
            />
            Show retired registers
          </label>

          <DataTable
            rows={registerRows}
            columns={registerColumns}
            rowKey={(row) => row.id}
            isLoading={registers.isLoading}
            emptyTitle="No registers"
            emptyDescription="A cashier cannot open a shift until a register exists."
            exportFileName="pos-registers"
          />

          {!can(['pos.register_manage']) && registerRows.length > 0 && (
            <p className="mt-3 text-xs text-muted-foreground">
              You can view registers but not change them.
            </p>
          )}
        </WorkspacePanel>
      )}

      {tab === 'stores' && (
        <WorkspacePanel
          eyebrow="Identity"
          title="Store profiles"
          description="One per selling warehouse. Drives the header on every receipt."
        >
          {storeRows.length === 0 ? (
            <WorkspaceEmptyState
              title="No store profiles"
              description="Receipts print a plain header until a warehouse is given a legal identity."
            />
          ) : (
            <DataTable
              rows={storeRows}
              columns={storeColumns}
              rowKey={(row) => row.id}
              isLoading={storeProfiles.isLoading}
              emptyTitle="No store profiles"
              emptyDescription="Give a warehouse a legal identity to sell from it."
              exportFileName="pos-store-profiles"
            />
          )}
        </WorkspacePanel>
      )}
    </WorkspacePage>
  )
}

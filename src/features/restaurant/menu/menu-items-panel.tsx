'use client'

import * as React from 'react'
import { WorkspacePanel } from '#/components/layout/workspace-page'
import { DataTable } from '#/components/data/data-table'
import type { DataTableColumn } from '#/components/data/data-table'
import {
  FilterBar,
  FilterSearch,
  FilterSelect,
  FilterTabs,
} from '#/components/data/filter-bar'
import { ConfirmDialog } from '#/components/feedback/confirm-dialog'
import { StatusChip } from '#/components/board/status-chip'
import { Button } from '#/components/ui/button'
import { MenuItemEditor } from '#/features/restaurant/menu/menu-item-editor'
import {
  ITEM_STATUS_OPTIONS,
  ITEM_STATUS_TONE,
  VISIBILITY_OPTIONS,
} from '#/features/restaurant/menu/menu-constants'
import { useKitchenStations } from '#/features/restaurant/menu/use-menu'
import { useMenuMutations } from '#/features/restaurant/menu/use-menu-mutations'
import {
  errorMessage,
  formatMoney,
  titleCase,
} from '#/features/restaurant/shared/format'

// The item catalog: filter, open the editor, or archive. Every item detail is
// edited through the editor drawer's tabs.

interface MenuRow {
  id: string
  name: string
}

interface CategoryRow {
  id: string
  name: string
  parentId: string | null
}

export interface MenuItemRow {
  id: string
  categoryId: string
  kitchenStationId: string | null
  code: string
  name: string
  basePrice: string
  prepTimeMinutes: number | null
  isFeatured: boolean
  isSeasonal: boolean
  visibility: string
  status: string
  updatedAt: string | Date
}

export function MenuItemsPanel({
  branchId,
  canManage,
  menus,
  activeMenuId,
  onMenuChange,
  categories,
  items,
  isLoading,
  isError,
}: {
  branchId: string | null
  canManage: boolean
  menus: Array<MenuRow>
  activeMenuId: string | null
  onMenuChange: (menuId: string) => void
  categories: Array<CategoryRow>
  items: Array<MenuItemRow>
  isLoading: boolean
  isError: boolean
}) {
  const stationsQuery = useKitchenStations(branchId)
  const mutations = useMenuMutations()

  const [search, setSearch] = React.useState('')
  const [categoryId, setCategoryId] = React.useState('')
  const [status, setStatus] = React.useState('')
  const [visibility, setVisibility] = React.useState('')
  const [editing, setEditing] = React.useState<{ id: string | null } | null>(
    null,
  )
  const [confirmItem, setConfirmItem] = React.useState<MenuItemRow | null>(null)
  const [confirmError, setConfirmError] = React.useState<string | null>(null)

  const stationName = new Map(
    (stationsQuery.data ?? []).map((station) => [station.id, station.name]),
  )
  const categoryName = new Map(
    categories.map((category) => [category.id, category.name]),
  )

  const term = search.trim().toLowerCase()
  const rows = items.filter((item) => {
    if (categoryId && item.categoryId !== categoryId) return false
    if (status && item.status !== status) return false
    if (visibility && item.visibility !== visibility) return false
    if (
      term &&
      !item.name.toLowerCase().includes(term) &&
      !item.code.toLowerCase().includes(term)
    ) {
      return false
    }
    return true
  })

  const columns: Array<DataTableColumn<MenuItemRow>> = [
    {
      id: 'name',
      header: 'Item',
      cell: (row) => (
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium">{row.name}</span>
          {row.isFeatured ? (
            <StatusChip tone="primary">Featured</StatusChip>
          ) : null}
          {row.isSeasonal ? (
            <StatusChip tone="info">Seasonal</StatusChip>
          ) : null}
        </span>
      ),
      sortValue: (row) => row.name,
    },
    {
      id: 'code',
      header: 'Code',
      cell: (row) => row.code,
      sortValue: (row) => row.code,
    },
    {
      id: 'category',
      header: 'Category',
      cell: (row) => categoryName.get(row.categoryId) ?? '—',
      sortValue: (row) => categoryName.get(row.categoryId) ?? '',
    },
    {
      id: 'price',
      header: 'Base price',
      align: 'end',
      cell: (row) => formatMoney(row.basePrice),
      sortValue: (row) => Number(row.basePrice),
    },
    {
      id: 'station',
      header: 'Station',
      cell: (row) =>
        row.kitchenStationId
          ? (stationName.get(row.kitchenStationId) ?? '—')
          : '—',
      defaultHidden: true,
    },
    {
      id: 'prep',
      header: 'Prep',
      align: 'end',
      cell: (row) => (row.prepTimeMinutes ? `${row.prepTimeMinutes}m` : '—'),
      sortValue: (row) => row.prepTimeMinutes ?? 0,
    },
    {
      id: 'visibility',
      header: 'Visibility',
      cell: (row) => titleCase(row.visibility),
      defaultHidden: true,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => (
        <StatusChip tone={ITEM_STATUS_TONE[row.status] ?? 'neutral'} dot>
          {titleCase(row.status)}
        </StatusChip>
      ),
      sortValue: (row) => row.status,
    },
    {
      id: 'actions',
      header: '',
      align: 'end',
      alwaysVisible: true,
      cell: (row) =>
        canManage ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={(event) => {
              event.stopPropagation()
              setConfirmError(null)
              setConfirmItem(row)
            }}
          >
            Archive
          </Button>
        ) : null,
    },
  ]

  async function submitArchive() {
    if (!confirmItem) return
    setConfirmError(null)
    try {
      await mutations.deleteItem.mutateAsync(confirmItem.id)
      setConfirmItem(null)
    } catch (error: unknown) {
      setConfirmError(errorMessage(error))
    }
  }

  return (
    <>
      <WorkspacePanel
        eyebrow="Catalog"
        title="Menu items"
        description="Open an item to edit its details, variants, pricing rules, modifiers, allergens, and availability."
      >
        <FilterBar className="mb-4">
          <FilterSearch
            value={search}
            onChange={setSearch}
            placeholder="Search name or code…"
          />
          <FilterSelect
            label="Menu"
            value={activeMenuId ?? ''}
            options={menus.map((menu) => ({
              value: menu.id,
              label: menu.name,
            }))}
            includeAll={false}
            onChange={(value) => {
              onMenuChange(value)
              setCategoryId('')
            }}
          />
          <FilterSelect
            label="Category"
            value={categoryId}
            options={categories.map((category) => ({
              value: category.id,
              label: category.name,
            }))}
            allLabel="All categories"
            onChange={setCategoryId}
          />
          <FilterSelect
            label="Visibility"
            value={visibility}
            options={VISIBILITY_OPTIONS.map((option) => ({ ...option }))}
            allLabel="Any visibility"
            onChange={setVisibility}
          />
          <FilterTabs
            tabs={[
              { value: '', label: 'All' },
              ...ITEM_STATUS_OPTIONS.map((option) => ({
                value: option.value,
                label: option.label,
              })),
            ]}
            value={status}
            onChange={setStatus}
          />
          {canManage ? (
            <Button
              type="button"
              onClick={() => setEditing({ id: null })}
              disabled={categories.length === 0}
            >
              New item
            </Button>
          ) : null}
        </FilterBar>

        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(row) => row.id}
          isLoading={isLoading}
          isError={isError}
          pageSize={15}
          enableColumnVisibility
          exportFileName="menu-items"
          onRowClick={(row) => setEditing({ id: row.id })}
          emptyTitle="No menu items"
          emptyDescription={
            categories.length === 0
              ? 'Create a category first — items always live inside one.'
              : 'Adjust the filters, or add the first item to this menu.'
          }
        />
      </WorkspacePanel>

      {editing ? (
        <MenuItemEditor
          itemId={editing.id}
          branchId={branchId}
          canManage={canManage}
          categories={categories}
          defaultCategoryId={categoryId || categories.at(0)?.id || null}
          onClose={() => setEditing(null)}
          onCreated={(id) => setEditing({ id })}
        />
      ) : null}

      <ConfirmDialog
        open={confirmItem !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmItem(null)
        }}
        tone="destructive"
        title="Archive this item?"
        description={
          confirmError ??
          `“${confirmItem?.name ?? ''}” stops being sellable and disappears from the ordering screens. Past orders keep it.`
        }
        confirmLabel="Archive"
        isPending={mutations.deleteItem.isPending}
        onConfirm={submitArchive}
      />
    </>
  )
}

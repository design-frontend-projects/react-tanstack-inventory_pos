'use client'

import * as React from 'react'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '#/components/ui/sheet'
import { FilterTabs } from '#/components/data/filter-bar'
import { StatusChip } from '#/components/board/status-chip'
import { ItemDetailsForm } from '#/features/restaurant/menu/item-details-form'
import { ItemVariantsTab } from '#/features/restaurant/menu/item-variants-tab'
import { ItemPricingTab } from '#/features/restaurant/menu/item-pricing-tab'
import { ItemModifiersTab } from '#/features/restaurant/menu/item-modifiers-tab'
import { ItemAllergensTagsTab } from '#/features/restaurant/menu/item-allergens-tags-tab'
import { ItemAvailabilityTab } from '#/features/restaurant/menu/item-availability-tab'
import { ITEM_STATUS_TONE } from '#/features/restaurant/menu/menu-constants'
import { useMenuItemAdminDetail } from '#/features/restaurant/menu/use-menu'
import { titleCase } from '#/features/restaurant/shared/format'

// One drawer per item, with a tab per facet. Each tab owns its own form and
// saves independently — a single wrapping form would nest forms and force
// unrelated writes to travel together.

type EditorTab =
  | 'details'
  | 'variants'
  | 'pricing'
  | 'modifiers'
  | 'attributes'
  | 'availability'

interface CategoryOption {
  id: string
  name: string
}

export function MenuItemEditor({
  itemId,
  branchId,
  canManage,
  categories,
  defaultCategoryId,
  onClose,
  onCreated,
}: {
  itemId: string | null
  branchId: string | null
  canManage: boolean
  categories: Array<CategoryOption>
  defaultCategoryId: string | null
  onClose: () => void
  onCreated: (id: string) => void
}) {
  const [tab, setTab] = React.useState<EditorTab>('details')
  const detailQuery = useMenuItemAdminDetail(itemId)
  const detail = detailQuery.data ?? null
  const isCreate = itemId === null

  React.useEffect(() => {
    if (isCreate) {
      setTab('details')
    }
  }, [isCreate])

  const item = detail?.item ?? null

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <SheetContent side="right" className="w-full sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>
            {isCreate ? 'New menu item' : (item?.name ?? 'Menu item')}
          </SheetTitle>
          <SheetDescription>
            {isCreate
              ? 'Fill in the details to create the item. The remaining tabs unlock once it exists.'
              : 'Each tab saves on its own — changes apply as soon as you save that tab.'}
          </SheetDescription>
          {item ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <StatusChip tone={ITEM_STATUS_TONE[item.status] ?? 'neutral'} dot>
                {titleCase(item.status)}
              </StatusChip>
              <span className="text-xs text-muted-foreground">{item.code}</span>
            </div>
          ) : null}
        </SheetHeader>

        {!isCreate ? (
          <div className="px-4">
            <FilterTabs
              className="flex-wrap"
              tabs={[
                { value: 'details', label: 'Details' },
                {
                  value: 'variants',
                  label: 'Variants',
                  count: detail?.variants.length,
                },
                {
                  value: 'pricing',
                  label: 'Pricing',
                  count: detail?.priceRules.length,
                },
                {
                  value: 'modifiers',
                  label: 'Modifiers',
                  count: detail?.modifierGroups.length,
                },
                {
                  value: 'attributes',
                  label: 'Allergens & tags',
                  count: detail
                    ? detail.allergens.length + detail.tags.length
                    : undefined,
                },
                {
                  value: 'availability',
                  label: 'Availability',
                  count: detail?.availability.length,
                },
              ]}
              value={tab}
              onChange={(value) => setTab(value as EditorTab)}
            />
          </div>
        ) : null}

        <div className="flex-1 overflow-y-auto px-4 pb-6">
          {!isCreate && detailQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading item…</p>
          ) : null}

          {!isCreate && detailQuery.isError ? (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              This item could not be loaded.
            </p>
          ) : null}

          {/* Keyed by item so the create → edit transition (and any switch to a
              different item) re-seeds the form state from the loaded row. */}
          {tab === 'details' ? (
            <ItemDetailsForm
              key={item?.id ?? 'new'}
              item={item}
              branchId={branchId}
              canManage={canManage}
              categories={categories}
              defaultCategoryId={defaultCategoryId}
              onCreated={onCreated}
            />
          ) : null}

          {tab === 'variants' && detail ? (
            <ItemVariantsTab
              menuItemId={detail.item.id}
              variants={detail.variants}
              canManage={canManage}
            />
          ) : null}

          {tab === 'pricing' && detail ? (
            <ItemPricingTab
              menuItemId={detail.item.id}
              priceRules={detail.priceRules}
              variants={detail.variants}
              canManage={canManage}
            />
          ) : null}

          {tab === 'modifiers' && detail ? (
            <ItemModifiersTab
              menuItemId={detail.item.id}
              branchId={branchId}
              attached={detail.modifierGroups}
              canManage={canManage}
            />
          ) : null}

          {tab === 'attributes' && detail ? (
            <ItemAllergensTagsTab
              menuItemId={detail.item.id}
              allergens={detail.allergens}
              tags={detail.tags}
              canManage={canManage}
            />
          ) : null}

          {tab === 'availability' && detail ? (
            <ItemAvailabilityTab
              menuItemId={detail.item.id}
              windows={detail.availability}
              canManage={canManage}
            />
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  )
}

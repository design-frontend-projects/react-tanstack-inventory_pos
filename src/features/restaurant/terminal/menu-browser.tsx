'use client'

import * as React from 'react'
import { Input } from '#/components/ui/input'
import {
  useMenuCategories,
  useMenuItems,
  useMenus,
} from '#/features/restaurant/menu/use-menu'
import { formatMoney } from '#/features/restaurant/shared/format'
import { cn } from '#/lib/utils'

// POS-style product surface: menu → category pills → item tiles, with a
// search box (`/` focuses it from the workspace shell). Tapping a tile opens
// the shared ItemConfigDialog via onPick.

export function MenuBrowser({
  branchId,
  currencyCode,
  onPick,
  searchRef,
}: {
  branchId: string | null
  currencyCode?: string
  onPick: (menuItemId: string) => void
  searchRef?: React.RefObject<HTMLInputElement | null>
}) {
  const menusQuery = useMenus(branchId)
  const [menuId, setMenuId] = React.useState<string | null>(null)
  const [categoryId, setCategoryId] = React.useState<string | null>(null)
  const [search, setSearch] = React.useState('')

  const menus = (menusQuery.data ?? []).filter((menu) => menu.isActive)
  const activeMenuId = menuId ?? menus[0]?.id ?? null
  const categoriesQuery = useMenuCategories(activeMenuId)
  const categories = categoriesQuery.data ?? []
  // A search always sweeps the whole menu; category filters apply otherwise.
  const itemsQuery = useMenuItems(search.trim() ? null : categoryId)

  const query = search.trim().toLowerCase()
  const items = (itemsQuery.data ?? []).filter((item) => {
    if (item.status !== 'ACTIVE') {
      return false
    }
    if (!query) {
      return true
    }
    return (
      item.name.toLowerCase().includes(query) ||
      (item.code ?? '').toLowerCase().includes(query)
    )
  })

  return (
    <section className="flex h-full flex-col overflow-hidden">
      <div className="p-3 pb-2">
        <Input
          ref={searchRef}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search the menu (press / to focus)"
          className="h-11 text-base"
        />
      </div>

      {menus.length > 1 ? (
        <div className="flex flex-wrap gap-2 px-3 pb-2">
          {menus.map((menu) => (
            <button
              key={menu.id}
              type="button"
              onClick={() => {
                setMenuId(menu.id)
                setCategoryId(null)
              }}
              className={cn(
                'pin-pill border px-3 py-1 text-xs font-medium',
                activeMenuId === menu.id
                  ? 'border-primary/50 bg-primary/10 text-primary'
                  : 'border-border bg-card',
              )}
            >
              {menu.name}
            </button>
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2 px-3 pb-2">
        <button
          type="button"
          onClick={() => setCategoryId(null)}
          className={cn(
            'pin-pill border px-3 py-1.5 text-sm font-medium',
            categoryId === null
              ? 'border-primary/50 bg-primary/10 text-primary'
              : 'border-border bg-card',
          )}
        >
          All
        </button>
        {categories.slice(0, 12).map((category) => (
          <button
            key={category.id}
            type="button"
            onClick={() => setCategoryId(category.id)}
            className={cn(
              'pin-pill border px-3 py-1.5 text-sm font-medium',
              categoryId === category.id
                ? 'border-primary/50 bg-primary/10 text-primary'
                : 'border-border bg-card',
            )}
          >
            {category.name}
          </button>
        ))}
      </div>

      <div className="grid flex-1 grid-cols-2 content-start gap-3 overflow-y-auto p-3 sm:grid-cols-3 xl:grid-cols-4">
        {itemsQuery.isLoading ? (
          <p className="col-span-full py-8 text-center text-sm text-muted-foreground">
            Loading the menu…
          </p>
        ) : items.length === 0 ? (
          <p className="col-span-full py-8 text-center text-sm text-muted-foreground">
            No items match.
          </p>
        ) : (
          items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onPick(item.id)}
              className="pin-card flex min-h-28 flex-col justify-between p-3 text-start transition hover:border-primary/50"
            >
              <span className="line-clamp-2 text-sm font-medium">
                {item.name}
              </span>
              <span className="mt-1 text-sm font-semibold text-primary">
                {formatMoney(item.basePrice, currencyCode)}
              </span>
            </button>
          ))
        )}
      </div>
    </section>
  )
}

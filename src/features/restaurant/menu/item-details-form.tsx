'use client'

import * as React from 'react'
import { Field, fieldInputClassName } from '#/components/forms/drawer-form'
import { Button } from '#/components/ui/button'
import {
  ITEM_STATUS_OPTIONS,
  VISIBILITY_OPTIONS,
} from '#/features/restaurant/menu/menu-constants'
import { useKitchenStations } from '#/features/restaurant/menu/use-menu'
import { useMenuMutations } from '#/features/restaurant/menu/use-menu-mutations'
import {
  menuItemCreateSchema,
  menuItemUpdateSchema,
} from '#/features/restaurant/menu/validation'
import { errorMessage } from '#/features/restaurant/shared/format'
import { cn } from '#/lib/utils'

// Scalar fields of a menu item. Nutrition is edited as key/value rows and
// serialized into the nutritionJson column.

interface NutritionRow {
  key: string
  value: string
}

interface ItemDetail {
  id: string
  categoryId: string
  kitchenStationId: string | null
  code: string
  name: string
  description: string | null
  basePrice: string
  prepTimeMinutes: number | null
  calorieCount: number | null
  nutritionJson: unknown
  cookingInstructions: string | null
  imageUrl: string | null
  isFeatured: boolean
  isSeasonal: boolean
  visibility: string
  status: string
  displayOrder: number
}

function toNutritionRows(value: unknown): Array<NutritionRow> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return []
  }
  return Object.entries(value as Record<string, unknown>).map(
    ([key, entry]) => ({
      key,
      value: String(entry ?? ''),
    }),
  )
}

export function ItemDetailsForm({
  item,
  branchId,
  canManage,
  categories,
  defaultCategoryId,
  onCreated,
}: {
  item: ItemDetail | null
  branchId: string | null
  canManage: boolean
  categories: Array<{ id: string; name: string }>
  defaultCategoryId: string | null
  onCreated: (id: string) => void
}) {
  const mutations = useMenuMutations()
  const stationsQuery = useKitchenStations(branchId)
  const [error, setError] = React.useState<string | null>(null)
  const [saved, setSaved] = React.useState(false)
  const [nutrition, setNutrition] = React.useState<Array<NutritionRow>>(() =>
    toNutritionRows(item?.nutritionJson),
  )
  const [fields, setFields] = React.useState<Record<string, string>>(() => ({
    categoryId: item?.categoryId ?? defaultCategoryId ?? '',
    kitchenStationId: item?.kitchenStationId ?? '',
    code: item?.code ?? '',
    name: item?.name ?? '',
    description: item?.description ?? '',
    basePrice: item?.basePrice ?? '0',
    prepTimeMinutes: item?.prepTimeMinutes?.toString() ?? '',
    calorieCount: item?.calorieCount?.toString() ?? '',
    cookingInstructions: item?.cookingInstructions ?? '',
    imageUrl: item?.imageUrl ?? '',
    isFeatured: item?.isFeatured ? 'yes' : 'no',
    isSeasonal: item?.isSeasonal ? 'yes' : 'no',
    visibility: item?.visibility ?? 'VISIBLE',
    status: item?.status ?? 'ACTIVE',
    displayOrder: item ? String(item.displayOrder) : '0',
  }))

  function field(key: string): string {
    return fields[key] ?? ''
  }
  function setField(key: string, value: string) {
    setSaved(false)
    setFields((current) => ({ ...current, [key]: value }))
  }

  function nutritionJson(): Record<string, string> | null {
    const entries = nutrition.filter((row) => row.key.trim().length > 0)
    if (entries.length === 0) {
      return null
    }
    return Object.fromEntries(entries.map((row) => [row.key.trim(), row.value]))
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    setSaved(false)

    const shared = {
      categoryId: field('categoryId'),
      kitchenStationId: field('kitchenStationId') || null,
      code: field('code'),
      name: field('name'),
      description: field('description') || null,
      basePrice: field('basePrice'),
      prepTimeMinutes: field('prepTimeMinutes')
        ? Number(field('prepTimeMinutes'))
        : null,
      calorieCount: field('calorieCount')
        ? Number(field('calorieCount'))
        : null,
      nutritionJson: nutritionJson(),
      cookingInstructions: field('cookingInstructions') || null,
      imageUrl: field('imageUrl') || null,
      isFeatured: field('isFeatured') === 'yes',
      isSeasonal: field('isSeasonal') === 'yes',
      visibility: field('visibility'),
      status: field('status'),
      displayOrder: Number(field('displayOrder') || '0'),
    }

    try {
      if (item) {
        const parsed = menuItemUpdateSchema.safeParse(shared)
        if (!parsed.success) {
          setError(parsed.error.issues[0]?.message ?? 'Check the form')
          return
        }
        await mutations.updateItem.mutateAsync({
          id: item.id,
          input: parsed.data,
        })
        setSaved(true)
        return
      }

      const parsed = menuItemCreateSchema.safeParse(shared)
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message ?? 'Check the form')
        return
      }
      const created = await mutations.createItem.mutateAsync(parsed.data)
      onCreated(created.id)
    } catch (submitError: unknown) {
      setError(errorMessage(submitError))
    }
  }

  const isPending =
    mutations.createItem.isPending || mutations.updateItem.isPending

  return (
    <form className="flex flex-col gap-4 pt-4" onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Code" required>
          <input
            className={fieldInputClassName}
            value={field('code')}
            onChange={(event) => setField('code', event.target.value)}
            disabled={!canManage}
            required
          />
        </Field>
        <Field label="Name" required>
          <input
            className={fieldInputClassName}
            value={field('name')}
            onChange={(event) => setField('name', event.target.value)}
            disabled={!canManage}
            required
          />
        </Field>
        <Field label="Category" required>
          <select
            className={fieldInputClassName}
            value={field('categoryId')}
            onChange={(event) => setField('categoryId', event.target.value)}
            disabled={!canManage}
            required
          >
            <option value="">Select a category…</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Kitchen station" hint="Routes tickets to the right line.">
          <select
            className={fieldInputClassName}
            value={field('kitchenStationId')}
            onChange={(event) =>
              setField('kitchenStationId', event.target.value)
            }
            disabled={!canManage}
          >
            <option value="">None</option>
            {(stationsQuery.data ?? []).map((station) => (
              <option key={station.id} value={station.id}>
                {station.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Base price" required>
          <input
            type="number"
            step="0.01"
            min="0"
            className={fieldInputClassName}
            value={field('basePrice')}
            onChange={(event) => setField('basePrice', event.target.value)}
            disabled={!canManage}
            required
          />
        </Field>
        <Field label="Display order">
          <input
            type="number"
            min={0}
            className={fieldInputClassName}
            value={field('displayOrder')}
            onChange={(event) => setField('displayOrder', event.target.value)}
            disabled={!canManage}
          />
        </Field>
        <Field label="Prep time (minutes)">
          <input
            type="number"
            min={0}
            className={fieldInputClassName}
            value={field('prepTimeMinutes')}
            onChange={(event) =>
              setField('prepTimeMinutes', event.target.value)
            }
            disabled={!canManage}
          />
        </Field>
        <Field label="Calories">
          <input
            type="number"
            min={0}
            className={fieldInputClassName}
            value={field('calorieCount')}
            onChange={(event) => setField('calorieCount', event.target.value)}
            disabled={!canManage}
          />
        </Field>
        <Field label="Visibility">
          <select
            className={fieldInputClassName}
            value={field('visibility')}
            onChange={(event) => setField('visibility', event.target.value)}
            disabled={!canManage}
          >
            {VISIBILITY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Status">
          <select
            className={fieldInputClassName}
            value={field('status')}
            onChange={(event) => setField('status', event.target.value)}
            disabled={!canManage}
          >
            {ITEM_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Featured">
          <select
            className={fieldInputClassName}
            value={field('isFeatured')}
            onChange={(event) => setField('isFeatured', event.target.value)}
            disabled={!canManage}
          >
            <option value="no">No</option>
            <option value="yes">Yes</option>
          </select>
        </Field>
        <Field label="Seasonal">
          <select
            className={fieldInputClassName}
            value={field('isSeasonal')}
            onChange={(event) => setField('isSeasonal', event.target.value)}
            disabled={!canManage}
          >
            <option value="no">No</option>
            <option value="yes">Yes</option>
          </select>
        </Field>
      </div>

      <Field label="Description">
        <textarea
          className={cn(fieldInputClassName, 'h-20 py-2')}
          value={field('description')}
          onChange={(event) => setField('description', event.target.value)}
          disabled={!canManage}
        />
      </Field>

      <Field
        label="Cooking instructions"
        hint="Shown to the kitchen, not to guests."
      >
        <textarea
          className={cn(fieldInputClassName, 'h-20 py-2')}
          value={field('cookingInstructions')}
          onChange={(event) =>
            setField('cookingInstructions', event.target.value)
          }
          disabled={!canManage}
        />
      </Field>

      <Field label="Image URL">
        <input
          type="url"
          className={fieldInputClassName}
          value={field('imageUrl')}
          onChange={(event) => setField('imageUrl', event.target.value)}
          disabled={!canManage}
        />
      </Field>
      {field('imageUrl') ? (
        <img
          src={field('imageUrl')}
          alt=""
          className="h-32 w-full rounded-xl object-cover"
          loading="lazy"
        />
      ) : null}

      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium text-foreground">Nutrition</span>
        {nutrition.map((row, index) => (
          <div key={index} className="flex items-center gap-2">
            <input
              className={fieldInputClassName}
              placeholder="Nutrient (e.g. protein_g)"
              value={row.key}
              onChange={(event) =>
                setNutrition((current) =>
                  current.map((entry, position) =>
                    position === index
                      ? { ...entry, key: event.target.value }
                      : entry,
                  ),
                )
              }
              disabled={!canManage}
            />
            <input
              className={fieldInputClassName}
              placeholder="Value"
              value={row.value}
              onChange={(event) =>
                setNutrition((current) =>
                  current.map((entry, position) =>
                    position === index
                      ? { ...entry, value: event.target.value }
                      : entry,
                  ),
                )
              }
              disabled={!canManage}
            />
            {canManage ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() =>
                  setNutrition((current) =>
                    current.filter((_, position) => position !== index),
                  )
                }
              >
                Remove
              </Button>
            ) : null}
          </div>
        ))}
        {canManage ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="self-start"
            onClick={() =>
              setNutrition((current) => [...current, { key: '', value: '' }])
            }
          >
            Add nutrient
          </Button>
        ) : null}
      </div>

      {error ? (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {canManage ? (
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={isPending}>
            {isPending ? 'Saving…' : item ? 'Save details' : 'Create item'}
          </Button>
          {saved ? (
            <span className="text-sm text-muted-foreground">Saved.</span>
          ) : null}
        </div>
      ) : null}
    </form>
  )
}

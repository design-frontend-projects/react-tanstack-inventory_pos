'use client'

import * as React from 'react'
import { Field, fieldInputClassName } from '#/components/forms/drawer-form'
import { Button } from '#/components/ui/button'
import {
  COMMON_ALLERGEN_CODES,
  COMMON_TAG_TYPES,
} from '#/features/restaurant/menu/menu-constants'
import { useMenuMutations } from '#/features/restaurant/menu/use-menu-mutations'
import {
  allergenSetSchema,
  tagSetSchema,
} from '#/features/restaurant/menu/validation'
import { errorMessage } from '#/features/restaurant/shared/format'

// Allergen declarations and merchandising tags. Both are stored as whole sets,
// so each list is edited locally and saved in one call.

interface AllergenRow {
  allergenCode: string
  label: string | null
}

interface TagRow {
  tagCode: string
  tagType: string
  label: string | null
}

export function ItemAllergensTagsTab({
  menuItemId,
  allergens,
  tags,
  canManage,
}: {
  menuItemId: string
  allergens: Array<AllergenRow>
  tags: Array<TagRow>
  canManage: boolean
}) {
  const mutations = useMenuMutations()
  const [allergenDraft, setAllergenDraft] = React.useState<Array<AllergenRow>>(
    () => allergens.map((row) => ({ ...row })),
  )
  const [tagDraft, setTagDraft] = React.useState<Array<TagRow>>(() =>
    tags.map((row) => ({ ...row })),
  )
  const [newAllergen, setNewAllergen] = React.useState({ code: '', label: '' })
  const [newTag, setNewTag] = React.useState({
    code: '',
    type: 'tag',
    label: '',
  })
  const [allergenError, setAllergenError] = React.useState<string | null>(null)
  const [tagError, setTagError] = React.useState<string | null>(null)

  function addAllergen() {
    const code = newAllergen.code.trim()
    if (!code) return
    if (
      allergenDraft.some(
        (row) => row.allergenCode.toLowerCase() === code.toLowerCase(),
      )
    ) {
      setAllergenError('That allergen is already listed.')
      return
    }
    setAllergenError(null)
    setAllergenDraft((current) => [
      ...current,
      { allergenCode: code, label: newAllergen.label.trim() || null },
    ])
    setNewAllergen({ code: '', label: '' })
  }

  function addTag() {
    const code = newTag.code.trim()
    if (!code) return
    const type = newTag.type.trim() || 'tag'
    if (
      tagDraft.some(
        (row) =>
          row.tagCode.toLowerCase() === code.toLowerCase() &&
          row.tagType.toLowerCase() === type.toLowerCase(),
      )
    ) {
      setTagError('That tag already exists for this type.')
      return
    }
    setTagError(null)
    setTagDraft((current) => [
      ...current,
      { tagCode: code, tagType: type, label: newTag.label.trim() || null },
    ])
    setNewTag({ code: '', type, label: '' })
  }

  async function saveAllergens() {
    setAllergenError(null)
    const parsed = allergenSetSchema.safeParse({
      menuItemId,
      allergens: allergenDraft,
    })
    if (!parsed.success) {
      setAllergenError(
        parsed.error.issues[0]?.message ?? 'Check the allergen list',
      )
      return
    }
    try {
      await mutations.setAllergens.mutateAsync(parsed.data)
    } catch (error: unknown) {
      setAllergenError(errorMessage(error))
    }
  }

  async function saveTags() {
    setTagError(null)
    const parsed = tagSetSchema.safeParse({ menuItemId, tags: tagDraft })
    if (!parsed.success) {
      setTagError(parsed.error.issues[0]?.message ?? 'Check the tag list')
      return
    }
    try {
      await mutations.setTags.mutateAsync(parsed.data)
    } catch (error: unknown) {
      setTagError(errorMessage(error))
    }
  }

  return (
    <div className="flex flex-col gap-6 pt-4">
      <section className="flex flex-col gap-3">
        <div>
          <p className="text-sm font-semibold">Allergens</p>
          <p className="text-xs text-muted-foreground">
            Declared to guests on the menu and the QR ordering pages.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {allergenDraft.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No allergens declared.
            </p>
          ) : (
            allergenDraft.map((row) => (
              <span
                key={row.allergenCode}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium"
              >
                {row.label ?? row.allergenCode}
                {canManage ? (
                  <button
                    type="button"
                    aria-label={`Remove ${row.allergenCode}`}
                    className="text-muted-foreground hover:text-destructive"
                    onClick={() =>
                      setAllergenDraft((current) =>
                        current.filter(
                          (entry) => entry.allergenCode !== row.allergenCode,
                        ),
                      )
                    }
                  >
                    ×
                  </button>
                ) : null}
              </span>
            ))
          )}
        </div>

        {canManage ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Allergen code">
                <input
                  list="menu-allergen-codes"
                  className={fieldInputClassName}
                  value={newAllergen.code}
                  onChange={(event) =>
                    setNewAllergen((current) => ({
                      ...current,
                      code: event.target.value,
                    }))
                  }
                />
                <datalist id="menu-allergen-codes">
                  {COMMON_ALLERGEN_CODES.map((code) => (
                    <option key={code} value={code} />
                  ))}
                </datalist>
              </Field>
              <Field label="Label" hint="Optional guest-facing wording.">
                <input
                  className={fieldInputClassName}
                  value={newAllergen.label}
                  onChange={(event) =>
                    setNewAllergen((current) => ({
                      ...current,
                      label: event.target.value,
                    }))
                  }
                />
              </Field>
            </div>

            {allergenError ? (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {allergenError}
              </p>
            ) : null}

            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={addAllergen}
              >
                Add allergen
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={saveAllergens}
                disabled={mutations.setAllergens.isPending}
              >
                {mutations.setAllergens.isPending
                  ? 'Saving…'
                  : 'Save allergens'}
              </Button>
            </div>
          </>
        ) : null}
      </section>

      <section className="flex flex-col gap-3 border-t border-border pt-5">
        <div>
          <p className="text-sm font-semibold">Tags</p>
          <p className="text-xs text-muted-foreground">
            Merchandising labels — diets, cuisines, spice levels, promotions.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {tagDraft.length === 0 ? (
            <p className="text-sm text-muted-foreground">No tags yet.</p>
          ) : (
            tagDraft.map((row) => (
              <span
                key={`${row.tagType}:${row.tagCode}`}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium"
              >
                <span className="text-muted-foreground">{row.tagType}</span>
                {row.label ?? row.tagCode}
                {canManage ? (
                  <button
                    type="button"
                    aria-label={`Remove ${row.tagCode}`}
                    className="text-muted-foreground hover:text-destructive"
                    onClick={() =>
                      setTagDraft((current) =>
                        current.filter(
                          (entry) =>
                            !(
                              entry.tagCode === row.tagCode &&
                              entry.tagType === row.tagType
                            ),
                        ),
                      )
                    }
                  >
                    ×
                  </button>
                ) : null}
              </span>
            ))
          )}
        </div>

        {canManage ? (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Tag type">
                <input
                  list="menu-tag-types"
                  className={fieldInputClassName}
                  value={newTag.type}
                  onChange={(event) =>
                    setNewTag((current) => ({
                      ...current,
                      type: event.target.value,
                    }))
                  }
                />
                <datalist id="menu-tag-types">
                  {COMMON_TAG_TYPES.map((type) => (
                    <option key={type} value={type} />
                  ))}
                </datalist>
              </Field>
              <Field label="Tag code">
                <input
                  className={fieldInputClassName}
                  value={newTag.code}
                  onChange={(event) =>
                    setNewTag((current) => ({
                      ...current,
                      code: event.target.value,
                    }))
                  }
                />
              </Field>
              <Field label="Label">
                <input
                  className={fieldInputClassName}
                  value={newTag.label}
                  onChange={(event) =>
                    setNewTag((current) => ({
                      ...current,
                      label: event.target.value,
                    }))
                  }
                />
              </Field>
            </div>

            {tagError ? (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {tagError}
              </p>
            ) : null}

            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={addTag}
              >
                Add tag
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={saveTags}
                disabled={mutations.setTags.isPending}
              >
                {mutations.setTags.isPending ? 'Saving…' : 'Save tags'}
              </Button>
            </div>
          </>
        ) : null}
      </section>
    </div>
  )
}

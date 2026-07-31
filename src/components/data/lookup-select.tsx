'use client'

import * as React from 'react'
import { Check, ChevronsUpDown, Plus } from 'lucide-react'
import { Button } from '#/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '#/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '#/components/ui/popover'
import { usePermissions } from '#/features/auth/use-permissions'
import { useLookup } from '#/features/lookups/use-lookup'
import { useLookupAdminMutations } from '#/features/lookups/use-lookup-admin'
import {
  useAreas,
  useCities,
  useCountries,
  useCurrencies,
  useLanguages,
  useStates,
  useTimezones,
} from '#/features/lookups/use-geo'
import { notifyError, notifySuccess } from '#/lib/toast/toast-store'
import { cn } from '#/lib/utils'
import type { LookupOption } from '#/features/lookups/lookup-types'
import type { LookupTypeCode } from '#/features/lookups/lookup-catalog'

// The replacement for every `const X_OPTIONS = [...]` array in the app.
//
// Below SEARCHABLE_THRESHOLD it renders a native <select> styled exactly like
// the inputs it replaces, so swapping a hardcoded list for this component is a
// mechanical edit with no visual regression. Above it, a searchable combobox.

const SEARCHABLE_THRESHOLD = 12

export const lookupSelectClassName =
  'h-9 w-full rounded-lg border border-border bg-card px-3 text-sm outline-none focus:border-primary/50'

export interface LookupSelectProps {
  value: string | null
  onChange: (code: string | null, option: LookupOption | null) => void
  options: ReadonlyArray<LookupOption>
  isLoading?: boolean
  placeholder?: string
  emptyMessage?: string
  allowClear?: boolean
  searchable?: boolean
  disabled?: boolean
  required?: boolean
  className?: string
  id?: string
  // Renders a hidden input so the value still submits inside a native <form>.
  name?: string
  renderOption?: (option: LookupOption) => React.ReactNode
  onCreate?: (label: string) => Promise<void> | void
  createLabel?: string
  // Notified as the user types. Callers that fetch server-side (CitySelect)
  // use this; everything else relies on the built-in client filter.
  onSearchChange?: (query: string) => void
}

function defaultRenderOption(option: LookupOption): React.ReactNode {
  return (
    <span className="flex min-w-0 items-center gap-2">
      {option.color ? (
        <span
          aria-hidden
          className="size-2 shrink-0 rounded-full"
          style={{ backgroundColor: option.color }}
        />
      ) : null}
      <span className="truncate">{option.label}</span>
      {!option.isSystem ? (
        <span className="shrink-0 rounded bg-muted px-1 text-[10px] uppercase text-muted-foreground">
          custom
        </span>
      ) : null}
    </span>
  )
}

// Presentation-only: takes options rather than fetching them, so a screen that
// already loaded a bundle does not trigger a second request per select.
export function LookupOptionSelect({
  value,
  onChange,
  options,
  isLoading = false,
  placeholder = 'Select…',
  emptyMessage = 'No options available.',
  allowClear = true,
  searchable,
  disabled = false,
  required = false,
  className,
  id,
  name,
  renderOption = defaultRenderOption,
  onCreate,
  createLabel = 'Add',
  onSearchChange,
}: LookupSelectProps) {
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState('')
  const [isCreating, setIsCreating] = React.useState(false)

  const useCombobox = searchable ?? options.length > SEARCHABLE_THRESHOLD
  const selected = options.find((option) => option.code === value) ?? null

  if (!useCombobox) {
    return (
      <select
        id={id}
        name={name}
        required={required}
        disabled={disabled || isLoading}
        className={cn(lookupSelectClassName, className)}
        value={value ?? ''}
        onChange={(event) => {
          const next = event.target.value
          onChange(
            next === '' ? null : next,
            options.find((option) => option.code === next) ?? null,
          )
        }}
      >
        <option value="">{isLoading ? 'Loading…' : placeholder}</option>
        {options.map((option) => (
          <option key={option.code} value={option.code}>
            {option.label}
            {option.isSystem ? '' : ' •'}
          </option>
        ))}
      </select>
    )
  }

  const filtered = query
    ? options.filter((option) =>
        `${option.label} ${option.code} ${option.labelAr ?? ''}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      )
    : options

  // Offer "Add" only when the typed text matches nothing — otherwise the user
  // is scrolling past an option they already have.
  const canCreate =
    Boolean(onCreate) &&
    query.trim().length > 1 &&
    !options.some((option) => option.label.toLowerCase() === query.trim().toLowerCase())

  return (
    <>
      {name ? <input type="hidden" name={name} value={value ?? ''} /> : null}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            disabled={disabled || isLoading}
            className={cn(
              'h-9 w-full justify-between rounded-lg px-3 text-sm font-normal',
              !selected && 'text-muted-foreground',
              className,
            )}
          >
            <span className="truncate">
              {isLoading ? 'Loading…' : (selected?.label ?? placeholder)}
            </span>
            <ChevronsUpDown className="ms-2 size-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
          <Command shouldFilter={false}>
            <CommandInput
              placeholder="Search…"
              value={query}
              onValueChange={(next) => {
                setQuery(next)
                onSearchChange?.(next)
              }}
            />
            <CommandList>
              <CommandEmpty>{emptyMessage}</CommandEmpty>
              <CommandGroup>
                {allowClear ? (
                  <CommandItem
                    value="__clear__"
                    onSelect={() => {
                      onChange(null, null)
                      setOpen(false)
                    }}
                  >
                    <span className="text-muted-foreground">{placeholder}</span>
                  </CommandItem>
                ) : null}
                {filtered.map((option) => (
                  <CommandItem
                    key={option.code}
                    value={option.code}
                    onSelect={() => {
                      onChange(option.code, option)
                      setOpen(false)
                    }}
                  >
                    <Check
                      className={cn(
                        'me-2 size-4 shrink-0',
                        option.code === value ? 'opacity-100' : 'opacity-0',
                      )}
                    />
                    {renderOption(option)}
                  </CommandItem>
                ))}
                {canCreate ? (
                  <CommandItem
                    value="__create__"
                    disabled={isCreating}
                    onSelect={async () => {
                      if (!onCreate) return
                      setIsCreating(true)
                      try {
                        await onCreate(query.trim())
                        setQuery('')
                        setOpen(false)
                      } finally {
                        setIsCreating(false)
                      }
                    }}
                  >
                    <Plus className="me-2 size-4 shrink-0" />
                    {createLabel} “{query.trim()}”
                  </CommandItem>
                ) : null}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </>
  )
}

export interface LookupSelectByTypeProps
  extends Omit<LookupSelectProps, 'options' | 'isLoading' | 'onCreate'> {
  typeCode: LookupTypeCode | string
  parentCode?: string | null
  includeInactive?: boolean
  // Renders "Add <query>" inline. Gated on `lookup.manage` AND the type
  // actually accepting tenant values — a locked enum can never grow a member.
  allowInlineCreate?: boolean
}

export function LookupSelect({
  typeCode,
  parentCode,
  includeInactive,
  allowInlineCreate = false,
  ...rest
}: LookupSelectByTypeProps) {
  const { can } = usePermissions()
  const lookup = useLookup(typeCode, { parentCode, includeInactive })
  const { createValue } = useLookupAdminMutations()

  const canCreate =
    allowInlineCreate && lookup.allowTenantValues && can(['lookup.manage'])

  return (
    <LookupOptionSelect
      {...rest}
      options={lookup.options}
      isLoading={lookup.isLoading}
      emptyMessage={
        lookup.isError ? 'Could not load options.' : `No ${lookup.typeName} values yet.`
      }
      onCreate={
        canCreate
          ? async (label) => {
              try {
                await createValue.mutateAsync({
                  input: {
                    typeCode,
                    // Derive a stable code from the label; the server
                    // re-validates and rejects anything unusable.
                    code: label
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '_')
                      .replace(/^_+|_+$/g, '')
                      .slice(0, 60),
                    label,
                  },
                })
                notifySuccess(`Added “${label}”`)
              } catch (error) {
                notifyError(error, 'Could not add value')
              }
            }
          : undefined
      }
      createLabel="Add"
    />
  )
}

// --- geography wrappers ------------------------------------------------------
// Thin adapters so an address form reads
// <CountrySelect value={…} onChange={…} /> instead of wiring four hooks.

type GeoSelectProps = Omit<LookupSelectProps, 'options' | 'isLoading' | 'onCreate'>

function toOption(row: {
  id: string
  code?: string
  label: string
  labelAr?: string | null
}): LookupOption {
  return {
    id: row.id,
    code: row.code ?? row.id,
    label: row.label,
    labelAr: row.labelAr ?? null,
    description: null,
    color: null,
    icon: null,
    sortOrder: 0,
    isDefault: false,
    isSystem: true,
    isOverridden: false,
    isHidden: false,
    isActive: true,
    isFavorite: false,
    parentCode: null,
    metadata: null,
  }
}

export function CountrySelect(props: GeoSelectProps) {
  const { options, isLoading } = useCountries()
  return (
    <LookupOptionSelect
      {...props}
      placeholder={props.placeholder ?? 'Select country'}
      options={options.map((row) => toOption(row))}
      isLoading={isLoading}
      searchable
    />
  )
}

export function StateSelect({
  countryCode,
  ...props
}: GeoSelectProps & { countryCode: string | null }) {
  const { options, isLoading } = useStates(countryCode)
  return (
    <LookupOptionSelect
      {...props}
      placeholder={props.placeholder ?? 'Select state'}
      // States/cities/areas are chosen by id, not code: two governorates in
      // different countries can share a slug.
      options={options.map((row) => ({ ...toOption(row), code: row.id }))}
      isLoading={isLoading}
      disabled={props.disabled || !countryCode}
    />
  )
}

export function CitySelect({
  stateId,
  countryCode,
  ...props
}: GeoSelectProps & { stateId: string | null; countryCode?: string | null }) {
  // Server-side search: the seeded EG/SA/AE set would fit client-side, but a
  // tenant that CSV-imports a large country must not load every city to filter.
  const [search, setSearch] = React.useState('')
  const { options, isLoading } = useCities(stateId, { countryCode, search })

  return (
    <LookupOptionSelect
      {...props}
      placeholder={props.placeholder ?? 'Select city'}
      options={options.map((row) => ({ ...toOption(row), code: row.id }))}
      isLoading={isLoading}
      searchable
      onSearchChange={setSearch}
      disabled={props.disabled || (!stateId && !countryCode)}
      onCreate={undefined}
      emptyMessage={search ? 'No matching city.' : 'No cities yet.'}
    />
  )
}

export function AreaSelect({
  cityId,
  deliverableOnly,
  ...props
}: GeoSelectProps & { cityId: string | null; deliverableOnly?: boolean }) {
  const { options, isLoading } = useAreas(cityId, { deliverableOnly })
  return (
    <LookupOptionSelect
      {...props}
      placeholder={props.placeholder ?? 'Select area'}
      options={options.map((row) => ({ ...toOption(row), code: row.id }))}
      isLoading={isLoading}
      disabled={props.disabled || !cityId}
    />
  )
}

export function CurrencySelect(props: GeoSelectProps) {
  const { options, isLoading } = useCurrencies()
  return (
    <LookupOptionSelect
      {...props}
      placeholder={props.placeholder ?? 'Select currency'}
      options={options.map((row) =>
        toOption({
          id: row.id,
          code: row.code,
          label: row.symbol ? `${row.code} — ${row.label} (${row.symbol})` : `${row.code} — ${row.label}`,
          labelAr: row.labelAr,
        }),
      )}
      isLoading={isLoading}
      searchable
    />
  )
}

export function TimezoneSelect({
  countryCode,
  ...props
}: GeoSelectProps & { countryCode?: string | null }) {
  const { options, isLoading } = useTimezones({ countryCode })
  return (
    <LookupOptionSelect
      {...props}
      placeholder={props.placeholder ?? 'Select timezone'}
      options={options.map((row) =>
        toOption({
          id: row.id,
          code: row.ianaName,
          label: `${formatOffset(row.utcOffsetMinutes)} ${row.ianaName}`,
          labelAr: row.labelAr,
        }),
      )}
      isLoading={isLoading}
      searchable
    />
  )
}

export function LanguageSelect({
  appLocalesOnly,
  ...props
}: GeoSelectProps & { appLocalesOnly?: boolean }) {
  const { options, isLoading } = useLanguages({ appLocalesOnly })
  return (
    <LookupOptionSelect
      {...props}
      placeholder={props.placeholder ?? 'Select language'}
      options={options.map((row) =>
        toOption({
          id: row.id,
          code: row.code,
          label: row.nativeName ? `${row.label} (${row.nativeName})` : row.label,
          labelAr: row.labelAr,
        }),
      )}
      isLoading={isLoading}
    />
  )
}

function formatOffset(minutes: number): string {
  const sign = minutes < 0 ? '-' : '+'
  const absolute = Math.abs(minutes)
  const hours = String(Math.floor(absolute / 60)).padStart(2, '0')
  const rest = String(absolute % 60).padStart(2, '0')
  return `(UTC${sign}${hours}:${rest})`
}

'use client'

import * as React from 'react'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { DataTable } from '#/components/data/data-table'
import { DrawerForm } from '#/components/forms/drawer-form'
import { FilterBar, FilterSearch, FilterTabs } from '#/components/data/filter-bar'
import {
  WorkspaceEmptyState,
  WorkspacePage,
  WorkspacePanel,
} from '#/components/layout/workspace-page'
import {
  ErrorNote,
  Field,
  FieldGrid,
  errorMessage,
  inputClassName,
} from '#/features/lookups/lookup-ui'
import { GEO_CSV_HEADERS } from '#/server/lookups/lookup-import'
import { usePlatformAccess } from '#/features/platform/use-platform-access'
import {
  usePlatCountries,
  usePlatCurrencies,
  usePlatLanguages,
  usePlatLookupMutations,
  usePlatLookupSummary,
  usePlatTimezones,
} from '#/features/platform/use-plat-lookups'
import { notifyError, notifySuccess } from '#/lib/toast/toast-store'
import type { DataTableColumn } from '#/components/data/data-table'
import type {
  PlatCountryRow,
  PlatCurrencyRow,
  PlatLanguageRow,
  PlatTimezoneRow,
} from '#/features/platform/use-plat-lookups'

// Platform-owner editor for the four global ISO catalogs, plus the CSV importer
// that extends geography beyond the EG/SA/AE set shipped in the seed.

type Tab = 'countries' | 'currencies' | 'timezones' | 'languages'

interface EditState {
  tab: Tab
  id: string
  title: string
  nameAr: string
  // country
  callingCode: string
  defaultCurrency: string
  defaultTimezone: string
  defaultLocale: string
  // currency
  symbol: string
  symbolNative: string
  decimalPlaces: string
  // timezone
  countryCode: string
  // language
  nativeName: string
  direction: 'ltr' | 'rtl'
  isAppLocale: boolean
  sortOrder: string
  isActive: boolean
}

function toNullable(value: string): string | null {
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function toOptionalInt(value: string): number | undefined {
  const trimmed = value.trim()
  if (trimmed === '') return undefined
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? Math.trunc(parsed) : undefined
}

function formatOffset(minutes: number): string {
  const sign = minutes < 0 ? '-' : '+'
  const absolute = Math.abs(minutes)
  const hours = String(Math.floor(absolute / 60)).padStart(2, '0')
  const rest = String(absolute % 60).padStart(2, '0')
  return `UTC${sign}${hours}:${rest}`
}

export function PlatformGeographyWorkspace() {
  const { canPlatform } = usePlatformAccess()
  const canView = canPlatform(['platform.geo_view'])
  const canManage = canPlatform(['platform.geo_manage'])
  const canImport = canPlatform(['platform.lookup_import'])

  const [tab, setTab] = React.useState<Tab>('countries')
  const [search, setSearch] = React.useState('')

  const summary = usePlatLookupSummary()
  const countries = usePlatCountries(tab === 'countries' ? search || undefined : undefined)
  const currencies = usePlatCurrencies(tab === 'currencies' ? search || undefined : undefined)
  const timezones = usePlatTimezones(tab === 'timezones' ? search || undefined : undefined)
  const languages = usePlatLanguages()

  const { updateCountry, updateCurrency, updateTimezone, updateLanguage, importGeography } =
    usePlatLookupMutations()

  const [edit, setEdit] = React.useState<EditState | null>(null)
  const [editError, setEditError] = React.useState<string | null>(null)

  const [csv, setCsv] = React.useState('')
  const [importOpen, setImportOpen] = React.useState(false)
  const [importError, setImportError] = React.useState<string | null>(null)
  const [preview, setPreview] = React.useState<
    Awaited<ReturnType<typeof importGeography.mutateAsync>> | null
  >(null)

  if (!canView) {
    return (
      <WorkspacePage
        eyebrow="Platform"
        title="Geography & currency"
        description="The global ISO catalogs every workspace reads from."
        metrics={[]}
      >
        <WorkspaceEmptyState
          title="Permission required"
          description="You need the platform geography viewer permission to open this screen."
        />
      </WorkspacePage>
    )
  }

  const openEdit = (state: EditState) => {
    setEdit(state)
    setEditError(null)
  }

  const submitEdit = async () => {
    if (!edit) return
    setEditError(null)

    try {
      if (edit.tab === 'countries') {
        await updateCountry.mutateAsync({
          id: edit.id,
          input: {
            nameAr: toNullable(edit.nameAr),
            callingCode: toNullable(edit.callingCode),
            defaultCurrency: toNullable(edit.defaultCurrency),
            defaultTimezone: toNullable(edit.defaultTimezone),
            defaultLocale: toNullable(edit.defaultLocale),
            sortOrder: toOptionalInt(edit.sortOrder),
            isActive: edit.isActive,
          },
        })
      } else if (edit.tab === 'currencies') {
        await updateCurrency.mutateAsync({
          id: edit.id,
          input: {
            nameAr: toNullable(edit.nameAr),
            symbol: toNullable(edit.symbol),
            symbolNative: toNullable(edit.symbolNative),
            decimalPlaces: toOptionalInt(edit.decimalPlaces),
            sortOrder: toOptionalInt(edit.sortOrder),
            isActive: edit.isActive,
          },
        })
      } else if (edit.tab === 'timezones') {
        await updateTimezone.mutateAsync({
          id: edit.id,
          input: {
            nameAr: toNullable(edit.nameAr),
            countryCode: toNullable(edit.countryCode),
            sortOrder: toOptionalInt(edit.sortOrder),
            isActive: edit.isActive,
          },
        })
      } else {
        await updateLanguage.mutateAsync({
          id: edit.id,
          input: {
            nameAr: toNullable(edit.nameAr),
            nativeName: toNullable(edit.nativeName),
            direction: edit.direction,
            isAppLocale: edit.isAppLocale,
            sortOrder: toOptionalInt(edit.sortOrder),
            isActive: edit.isActive,
          },
        })
      }

      notifySuccess('Saved')
      setEdit(null)
    } catch (error) {
      setEditError(errorMessage(error))
    }
  }

  // Dry run first, always: a bad CSV should surface as a preview, not as a
  // half-written geography tree.
  const runImport = async (dryRun: boolean) => {
    setImportError(null)
    try {
      const result = await importGeography.mutateAsync({ csv, dryRun })
      setPreview(result)
      if (!dryRun) {
        notifySuccess('Geography imported')
        setImportOpen(false)
        setCsv('')
        setPreview(null)
      }
    } catch (error) {
      setImportError(errorMessage(error))
      notifyError(error, 'Import failed')
    }
  }

  const editAction = <TRow extends { id: string }>(
    build: (row: TRow) => EditState,
  ): DataTableColumn<TRow> => ({
    id: 'actions',
    header: '',
    align: 'end',
    alwaysVisible: true,
    cell: (row) =>
      canManage ? (
        <Button size="sm" variant="outline" onClick={() => openEdit(build(row))}>
          Edit
        </Button>
      ) : null,
  })

  const baseEdit = (tabName: Tab, id: string, title: string): EditState => ({
    tab: tabName,
    id,
    title,
    nameAr: '',
    callingCode: '',
    defaultCurrency: '',
    defaultTimezone: '',
    defaultLocale: '',
    symbol: '',
    symbolNative: '',
    decimalPlaces: '',
    countryCode: '',
    nativeName: '',
    direction: 'ltr',
    isAppLocale: false,
    sortOrder: '',
    isActive: true,
  })

  const countryColumns: Array<DataTableColumn<PlatCountryRow>> = [
    {
      id: 'name',
      header: 'Country',
      alwaysVisible: true,
      sortValue: (row) => row.name,
      exportValue: (row) => row.name,
      cell: (row) => (
        <span className="flex items-center gap-2">
          <span aria-hidden>{row.flagEmoji ?? ''}</span>
          <span className="font-medium">{row.name}</span>
          <span className="font-mono text-xs text-muted-foreground">{row.code}</span>
        </span>
      ),
    },
    {
      id: 'nameAr',
      header: 'Arabic',
      exportValue: (row) => row.nameAr ?? '',
      cell: (row) => (
        <span dir="rtl" className={row.nameAr ? '' : 'text-muted-foreground'}>
          {row.nameAr ?? 'Not translated'}
        </span>
      ),
    },
    {
      id: 'dial',
      header: 'Dial',
      exportValue: (row) => row.callingCode ?? '',
      cell: (row) => row.callingCode ?? '—',
    },
    {
      id: 'currency',
      header: 'Currency',
      exportValue: (row) => row.defaultCurrency ?? '',
      cell: (row) => row.defaultCurrency ?? '—',
    },
    {
      id: 'timezone',
      header: 'Timezone',
      defaultHidden: true,
      exportValue: (row) => row.defaultTimezone ?? '',
      cell: (row) => <span className="text-xs">{row.defaultTimezone ?? '—'}</span>,
    },
    {
      id: 'status',
      header: 'Status',
      exportValue: (row) => (row.isActive ? 'active' : 'inactive'),
      cell: (row) => (row.isActive ? null : <Badge variant="outline">Inactive</Badge>),
    },
    editAction<PlatCountryRow>((row) => ({
      ...baseEdit('countries', row.id, row.name),
      nameAr: row.nameAr ?? '',
      callingCode: row.callingCode ?? '',
      defaultCurrency: row.defaultCurrency ?? '',
      defaultTimezone: row.defaultTimezone ?? '',
      defaultLocale: row.defaultLocale ?? '',
      sortOrder: String(row.sortOrder),
      isActive: row.isActive,
    })),
  ]

  const currencyColumns: Array<DataTableColumn<PlatCurrencyRow>> = [
    {
      id: 'code',
      header: 'Currency',
      alwaysVisible: true,
      sortValue: (row) => row.code,
      exportValue: (row) => row.code,
      cell: (row) => (
        <span className="flex items-center gap-2">
          <span className="font-mono font-medium">{row.code}</span>
          <span>{row.name}</span>
        </span>
      ),
    },
    {
      id: 'nameAr',
      header: 'Arabic',
      exportValue: (row) => row.nameAr ?? '',
      cell: (row) => (
        <span dir="rtl" className={row.nameAr ? '' : 'text-muted-foreground'}>
          {row.nameAr ?? 'Not translated'}
        </span>
      ),
    },
    {
      id: 'symbol',
      header: 'Symbol',
      exportValue: (row) => row.symbol ?? '',
      cell: (row) => row.symbolNative ?? row.symbol ?? '—',
    },
    {
      id: 'decimals',
      header: 'Decimals',
      align: 'end',
      sortValue: (row) => row.decimalPlaces,
      exportValue: (row) => row.decimalPlaces,
      cell: (row) => <span className="tabular-nums">{row.decimalPlaces}</span>,
    },
    editAction<PlatCurrencyRow>((row) => ({
      ...baseEdit('currencies', row.id, `${row.code} — ${row.name}`),
      nameAr: row.nameAr ?? '',
      symbol: row.symbol ?? '',
      symbolNative: row.symbolNative ?? '',
      decimalPlaces: String(row.decimalPlaces),
      sortOrder: String(row.sortOrder),
      isActive: row.isActive,
    })),
  ]

  const timezoneColumns: Array<DataTableColumn<PlatTimezoneRow>> = [
    {
      id: 'iana',
      header: 'Timezone',
      alwaysVisible: true,
      sortValue: (row) => row.utcOffsetMinutes,
      exportValue: (row) => row.ianaName,
      cell: (row) => (
        <span className="flex flex-col">
          <span className="font-medium">{row.ianaName}</span>
          <span className="text-xs text-muted-foreground">{row.name}</span>
        </span>
      ),
    },
    {
      id: 'offset',
      header: 'Offset',
      sortValue: (row) => row.utcOffsetMinutes,
      exportValue: (row) => formatOffset(row.utcOffsetMinutes),
      cell: (row) => (
        <span className="font-mono text-xs">{formatOffset(row.utcOffsetMinutes)}</span>
      ),
    },
    {
      id: 'country',
      header: 'Country',
      exportValue: (row) => row.countryCode ?? '',
      cell: (row) => row.countryCode ?? '—',
    },
    editAction<PlatTimezoneRow>((row) => ({
      ...baseEdit('timezones', row.id, row.ianaName),
      nameAr: row.nameAr ?? '',
      countryCode: row.countryCode ?? '',
      sortOrder: String(row.sortOrder),
      isActive: row.isActive,
    })),
  ]

  const languageColumns: Array<DataTableColumn<PlatLanguageRow>> = [
    {
      id: 'name',
      header: 'Language',
      alwaysVisible: true,
      sortValue: (row) => row.name,
      exportValue: (row) => row.name,
      cell: (row) => (
        <span className="flex items-center gap-2">
          <span className="font-mono text-xs">{row.code}</span>
          <span className="font-medium">{row.name}</span>
        </span>
      ),
    },
    {
      id: 'native',
      header: 'Native',
      exportValue: (row) => row.nativeName ?? '',
      cell: (row) => row.nativeName ?? '—',
    },
    {
      id: 'direction',
      header: 'Direction',
      exportValue: (row) => row.direction,
      cell: (row) => <span className="uppercase">{row.direction}</span>,
    },
    {
      id: 'appLocale',
      header: 'UI language',
      exportValue: (row) => (row.isAppLocale ? 'yes' : 'no'),
      cell: (row) =>
        row.isAppLocale ? <Badge variant="secondary">Shipped</Badge> : null,
    },
    editAction<PlatLanguageRow>((row) => ({
      ...baseEdit('languages', row.id, row.name),
      nameAr: row.nameAr ?? '',
      nativeName: row.nativeName ?? '',
      direction: row.direction === 'rtl' ? 'rtl' : 'ltr',
      isAppLocale: row.isAppLocale,
      sortOrder: String(row.sortOrder),
      isActive: row.isActive,
    })),
  ]

  const activeTable = {
    countries: {
      columns: countryColumns as Array<DataTableColumn<never>>,
      rows: (countries.data ?? []) as Array<never>,
      isLoading: countries.isLoading,
      isError: countries.isError,
    },
    currencies: {
      columns: currencyColumns as Array<DataTableColumn<never>>,
      rows: (currencies.data ?? []) as Array<never>,
      isLoading: currencies.isLoading,
      isError: currencies.isError,
    },
    timezones: {
      columns: timezoneColumns as Array<DataTableColumn<never>>,
      rows: (timezones.data ?? []) as Array<never>,
      isLoading: timezones.isLoading,
      isError: timezones.isError,
    },
    languages: {
      columns: languageColumns as Array<DataTableColumn<never>>,
      rows: (languages.data ?? []) as Array<never>,
      isLoading: languages.isLoading,
      isError: languages.isError,
    },
  }[tab]

  return (
    <WorkspacePage
      eyebrow="Platform"
      title="Geography & currency"
      description="ISO 3166 countries, ISO 4217 currencies, IANA timezones and languages — the catalogs every workspace picker reads from."
      metrics={[
        {
          label: 'Countries',
          value: summary.isLoading ? '—' : String(summary.data?.countries ?? 0),
          hint: `${summary.data?.currencies ?? 0} currencies`,
          tone: 'red',
        },
        {
          label: 'Cities',
          value: summary.isLoading ? '—' : String(summary.data?.cities ?? 0),
          hint: `${summary.data?.states ?? 0} states · ${summary.data?.areas ?? 0} areas`,
          tone: 'accent',
        },
        {
          label: 'Timezones',
          value: summary.isLoading ? '—' : String(summary.data?.timezones ?? 0),
          hint: `${summary.data?.languages ?? 0} languages`,
          tone: 'neutral',
        },
      ]}
      actions={
        canImport ? (
          <Button variant="outline" onClick={() => setImportOpen(true)}>
            Import geography (CSV)
          </Button>
        ) : null
      }
    >
      <WorkspacePanel
        eyebrow="Catalogs"
        title="Global reference data"
        description="Translations, symbols and defaults are editable. Codes are not — they are the join between this catalog and every stored record."
      >
        <div className="flex flex-col gap-4">
          <FilterTabs
            value={tab}
            onChange={(next) => {
              setTab(next as Tab)
              setSearch('')
            }}
            tabs={[
              { value: 'countries', label: 'Countries', count: summary.data?.countries },
              { value: 'currencies', label: 'Currencies', count: summary.data?.currencies },
              { value: 'timezones', label: 'Timezones', count: summary.data?.timezones },
              { value: 'languages', label: 'Languages', count: summary.data?.languages },
            ]}
          />
          {tab !== 'languages' ? (
            <FilterBar>
              <FilterSearch
                value={search}
                onChange={setSearch}
                placeholder={`Search ${tab}…`}
              />
            </FilterBar>
          ) : null}
          <DataTable
            columns={activeTable.columns}
            rows={activeTable.rows}
            rowKey={(row: { id: string }) => row.id}
            isLoading={activeTable.isLoading}
            isError={activeTable.isError}
            errorMessage="Could not load this catalog."
            emptyTitle="Nothing found"
            emptyDescription="Try a different search term."
            pageSize={25}
            enableColumnVisibility
            exportFileName={`platform-${tab}`}
          />
        </div>
      </WorkspacePanel>

      <DrawerForm
        open={edit !== null}
        onOpenChange={(next) => {
          if (!next) setEdit(null)
        }}
        title={edit ? `Edit ${edit.title}` : ''}
        description="Applies to every workspace immediately."
        onSubmit={submitEdit}
        isPending={
          updateCountry.isPending ||
          updateCurrency.isPending ||
          updateTimezone.isPending ||
          updateLanguage.isPending
        }
        error={editError}
      >
        {edit ? (
          <div className="flex flex-col gap-4">
            <ErrorNote error={editError} />
            <FieldGrid>
              <Field label="Arabic name" span={2}>
                <input
                  className={inputClassName}
                  dir="rtl"
                  value={edit.nameAr}
                  onChange={(event) => setEdit({ ...edit, nameAr: event.target.value })}
                />
              </Field>

              {edit.tab === 'countries' ? (
                <>
                  <Field label="Calling code">
                    <input
                      className={inputClassName}
                      value={edit.callingCode}
                      onChange={(event) =>
                        setEdit({ ...edit, callingCode: event.target.value })
                      }
                    />
                  </Field>
                  <Field label="Default currency" hint="ISO 4217 code.">
                    <input
                      className={inputClassName}
                      value={edit.defaultCurrency}
                      onChange={(event) =>
                        setEdit({ ...edit, defaultCurrency: event.target.value })
                      }
                    />
                  </Field>
                  <Field label="Default timezone" hint="IANA name.">
                    <input
                      className={inputClassName}
                      value={edit.defaultTimezone}
                      onChange={(event) =>
                        setEdit({ ...edit, defaultTimezone: event.target.value })
                      }
                    />
                  </Field>
                  <Field label="Default locale">
                    <input
                      className={inputClassName}
                      value={edit.defaultLocale}
                      onChange={(event) =>
                        setEdit({ ...edit, defaultLocale: event.target.value })
                      }
                    />
                  </Field>
                </>
              ) : null}

              {edit.tab === 'currencies' ? (
                <>
                  <Field label="Symbol">
                    <input
                      className={inputClassName}
                      value={edit.symbol}
                      onChange={(event) => setEdit({ ...edit, symbol: event.target.value })}
                    />
                  </Field>
                  <Field label="Native symbol">
                    <input
                      className={inputClassName}
                      value={edit.symbolNative}
                      onChange={(event) =>
                        setEdit({ ...edit, symbolNative: event.target.value })
                      }
                    />
                  </Field>
                  <Field
                    label="Decimal places"
                    hint="ISO minor units — 0 for JPY, 3 for KWD."
                  >
                    <input
                      className={inputClassName}
                      type="number"
                      min={0}
                      max={6}
                      value={edit.decimalPlaces}
                      onChange={(event) =>
                        setEdit({ ...edit, decimalPlaces: event.target.value })
                      }
                    />
                  </Field>
                </>
              ) : null}

              {edit.tab === 'timezones' ? (
                <Field label="Country code">
                  <input
                    className={inputClassName}
                    value={edit.countryCode}
                    onChange={(event) => setEdit({ ...edit, countryCode: event.target.value })}
                  />
                </Field>
              ) : null}

              {edit.tab === 'languages' ? (
                <>
                  <Field label="Native name">
                    <input
                      className={inputClassName}
                      value={edit.nativeName}
                      onChange={(event) =>
                        setEdit({ ...edit, nativeName: event.target.value })
                      }
                    />
                  </Field>
                  <Field label="Direction">
                    <select
                      className={inputClassName}
                      value={edit.direction}
                      onChange={(event) =>
                        setEdit({ ...edit, direction: event.target.value as 'ltr' | 'rtl' })
                      }
                    >
                      <option value="ltr">Left to right</option>
                      <option value="rtl">Right to left</option>
                    </select>
                  </Field>
                </>
              ) : null}

              <Field label="Sort order">
                <input
                  className={inputClassName}
                  type="number"
                  min={0}
                  value={edit.sortOrder}
                  onChange={(event) => setEdit({ ...edit, sortOrder: event.target.value })}
                />
              </Field>
            </FieldGrid>

            <div className="flex flex-wrap gap-6">
              {edit.tab === 'languages' ? (
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={edit.isAppLocale}
                    onChange={(event) =>
                      setEdit({ ...edit, isAppLocale: event.target.checked })
                    }
                  />
                  The app ships a UI translation for this language
                </label>
              ) : null}
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={edit.isActive}
                  onChange={(event) => setEdit({ ...edit, isActive: event.target.checked })}
                />
                Active
              </label>
            </div>
          </div>
        ) : null}
      </DrawerForm>

      <DrawerForm
        open={importOpen}
        onOpenChange={(next) => {
          setImportOpen(next)
          if (!next) {
            setPreview(null)
            setImportError(null)
          }
        }}
        title="Import geography"
        description="Paste a CSV of states, cities and areas. Nothing is written until you commit the previewed result."
        onSubmit={() => runImport(false)}
        isPending={importGeography.isPending}
        error={importError}
        submitLabel="Commit import"
        submitDisabled={!preview || preview.issues.length > 0}
        className="sm:max-w-2xl"
      >
        <div className="flex flex-col gap-4">
          <ErrorNote error={importError} />
          <Field label="CSV" hint={`Columns: ${GEO_CSV_HEADERS.join(', ')}`}>
            <textarea
              className={`${inputClassName} h-56 py-2 font-mono text-xs`}
              value={csv}
              onChange={(event) => {
                setCsv(event.target.value)
                setPreview(null)
              }}
              placeholder={`${GEO_CSV_HEADERS.join(',')}\nJO,JO-AM,Amman,عمان,governorate,amman,Amman,عمان,,,,,,`}
            />
          </Field>

          <div className="flex justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={csv.trim() === '' || importGeography.isPending}
              onClick={() => runImport(true)}
            >
              Preview
            </Button>
          </div>

          {preview ? (
            <div className="rounded-lg border border-border bg-muted/40 p-4 text-sm">
              <p className="font-semibold">
                {preview.statesCreated} states · {preview.citiesCreated} cities ·{' '}
                {preview.areasCreated} areas
              </p>
              <p className="mt-1 text-muted-foreground">
                {preview.rows} row{preview.rows === 1 ? '' : 's'} parsed ·{' '}
                {preview.skipped} skipped.
              </p>
              {preview.issues.length > 0 ? (
                <ul className="mt-3 flex flex-col gap-1 text-destructive">
                  {preview.issues.slice(0, 20).map((issue, index) => (
                    <li key={`${issue.row}-${index}`}>
                      Row {issue.row}
                      {issue.column ? ` · ${issue.column}` : ''}: {issue.message}
                    </li>
                  ))}
                  {preview.issues.length > 20 ? (
                    <li>…and {preview.issues.length - 20} more.</li>
                  ) : null}
                </ul>
              ) : (
                <p className="mt-3 text-emerald-600 dark:text-emerald-400">
                  No problems found — ready to commit.
                </p>
              )}
            </div>
          ) : null}
        </div>
      </DrawerForm>
    </WorkspacePage>
  )
}

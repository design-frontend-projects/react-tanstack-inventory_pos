'use client'

import * as React from 'react'
import { Button } from '#/components/ui/button'
import {
  WorkspacePage,
  WorkspacePanel,
} from '#/components/layout/workspace-page'
import {
  CountrySelect,
  CurrencySelect,
  LanguageSelect,
  LookupSelect,
  TimezoneSelect,
} from '#/components/data/lookup-select'
import { usePermissions } from '#/features/auth/use-permissions'
import {
  ErrorNote,
  Field,
  FieldGrid,
  PermissionRequired,
  errorMessage,
  inputClassName,
} from '#/features/lookups/lookup-ui'
import { useCountries } from '#/features/lookups/use-geo'
import {
  useOrganizationMutations,
  useTenantOrganization,
} from '#/features/lookups/use-organization'
import { notifySuccess } from '#/lib/toast/toast-store'

// The tenant-side organization profile. Until this screen existed, country /
// currency / timezone / locale on TenantAccount were only editable from the
// platform console — a workspace owner could not correct their own address.
//
// Every field here is backed by a reference catalog, which is why it lives in
// the lookups module rather than under settings/*.

interface FormState {
  name: string
  industry: string | null
  country: string | null
  defaultCurrency: string | null
  defaultLocale: string | null
  timezone: string | null
  taxNumber: string
  registrationNumber: string
  contactEmail: string
  contactPhone: string
  website: string
  logoUrl: string
  notes: string
}

const EMPTY_FORM: FormState = {
  name: '',
  industry: null,
  country: null,
  defaultCurrency: null,
  defaultLocale: null,
  timezone: null,
  taxNumber: '',
  registrationNumber: '',
  contactEmail: '',
  contactPhone: '',
  website: '',
  logoUrl: '',
  notes: '',
}

function toNullable(value: string): string | null {
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

export function OrganizationWorkspace() {
  const { can } = usePermissions()
  const canView = can(['tenant.view'])
  const canEdit = can(['tenant.update'])

  const organization = useTenantOrganization()
  const { update } = useOrganizationMutations()
  const countries = useCountries()

  const [form, setForm] = React.useState<FormState>(EMPTY_FORM)
  const [loadedId, setLoadedId] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  // Hydrate once per workspace: re-syncing on every query settle would discard
  // in-progress edits when the 5-minute staleTime lapses.
  React.useEffect(() => {
    const data = organization.data
    if (!data || data.id === loadedId) return

    setForm({
      name: data.name,
      industry: data.industry,
      country: data.country,
      defaultCurrency: data.defaultCurrency,
      defaultLocale: data.defaultLocale,
      timezone: data.timezone,
      taxNumber: data.taxNumber ?? '',
      registrationNumber: data.registrationNumber ?? '',
      contactEmail: data.contactEmail ?? '',
      contactPhone: data.contactPhone ?? '',
      website: data.website ?? '',
      logoUrl: data.logoUrl ?? '',
      notes: data.notes ?? '',
    })
    setLoadedId(data.id)
  }, [organization.data, loadedId])

  if (!canView) {
    return (
      <WorkspacePage
        eyebrow="Settings"
        title="Organization profile"
        description="Legal identity, address and regional defaults for this workspace."
        metrics={[]}
      >
        <PermissionRequired what="the organization profile" />
      </WorkspacePage>
    )
  }

  // Picking a country pre-fills the regional defaults that are almost always
  // right for it — the user can still override any of them.
  const applyCountryDefaults = (code: string | null) => {
    const country = countries.options.find((row) => row.code === code)
    setForm((current) => ({
      ...current,
      country: code,
      defaultCurrency: current.defaultCurrency ?? country?.defaultCurrency ?? null,
      timezone: current.timezone ?? country?.defaultTimezone ?? null,
      defaultLocale: current.defaultLocale ?? country?.defaultLocale ?? null,
    }))
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)

    try {
      await update.mutateAsync({
        input: {
          name: form.name,
          industry: toNullable(form.industry ?? ''),
          country: form.country,
          defaultCurrency: form.defaultCurrency,
          defaultLocale: form.defaultLocale,
          timezone: form.timezone,
          taxNumber: toNullable(form.taxNumber),
          registrationNumber: toNullable(form.registrationNumber),
          contactEmail: toNullable(form.contactEmail),
          contactPhone: toNullable(form.contactPhone),
          website: toNullable(form.website),
          logoUrl: toNullable(form.logoUrl),
          notes: toNullable(form.notes),
        },
      })
      notifySuccess('Organization profile saved')
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  const data = organization.data

  return (
    <WorkspacePage
      eyebrow="Settings"
      title="Organization profile"
      description="Legal identity, contact details and the regional defaults every other screen inherits — currency, timezone and language."
      metrics={[
        {
          label: 'Country',
          value: data?.countryName ?? data?.country ?? '—',
          hint: 'Drives address and tax pickers',
          tone: 'red',
        },
        {
          label: 'Currency',
          value: data?.defaultCurrency ?? '—',
          hint: data?.currencyName ?? 'Default for new documents',
          tone: 'accent',
        },
        {
          label: 'Timezone',
          value: data?.timezone ?? '—',
          hint: 'Used for reports and shift cut-offs',
          tone: 'neutral',
        },
      ]}
    >
      <form onSubmit={submit} className="contents">
        <WorkspacePanel
          eyebrow="Identity"
          title="Legal identity"
          description="How this workspace appears on documents and invoices."
        >
          <div className="flex flex-col gap-4">
            <ErrorNote error={error} />
            <FieldGrid>
              <Field label="Workspace name" required span={2}>
                <input
                  className={inputClassName}
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  disabled={!canEdit}
                  required
                />
              </Field>
              <Field label="Industry / activity">
                <LookupSelect
                  typeCode="org.business_type"
                  value={form.industry}
                  onChange={(code) => setForm({ ...form, industry: code })}
                  disabled={!canEdit}
                  allowInlineCreate
                />
              </Field>
              <Field label="Tax number">
                <input
                  className={inputClassName}
                  value={form.taxNumber}
                  onChange={(event) => setForm({ ...form, taxNumber: event.target.value })}
                  disabled={!canEdit}
                />
              </Field>
              <Field label="Registration number">
                <input
                  className={inputClassName}
                  value={form.registrationNumber}
                  onChange={(event) =>
                    setForm({ ...form, registrationNumber: event.target.value })
                  }
                  disabled={!canEdit}
                />
              </Field>
              <Field label="Logo URL">
                <input
                  className={inputClassName}
                  value={form.logoUrl}
                  onChange={(event) => setForm({ ...form, logoUrl: event.target.value })}
                  disabled={!canEdit}
                />
              </Field>
            </FieldGrid>
          </div>
        </WorkspacePanel>

        <WorkspacePanel
          eyebrow="Regional"
          title="Country & regional defaults"
          description="Choosing a country pre-fills its currency, timezone and language. Every one of them stays editable."
        >
          <FieldGrid>
            <Field label="Country">
              <CountrySelect
                value={form.country}
                onChange={applyCountryDefaults}
                disabled={!canEdit}
              />
            </Field>
            <Field label="Default currency" hint="Used for new documents and pricing.">
              <CurrencySelect
                value={form.defaultCurrency}
                onChange={(code) => setForm({ ...form, defaultCurrency: code })}
                disabled={!canEdit}
              />
            </Field>
            <Field label="Timezone">
              <TimezoneSelect
                value={form.timezone}
                countryCode={form.country}
                onChange={(code) => setForm({ ...form, timezone: code })}
                disabled={!canEdit}
              />
            </Field>
            <Field label="Default language" hint="Only languages the app ships translations for.">
              <LanguageSelect
                value={form.defaultLocale}
                appLocalesOnly
                onChange={(code) => setForm({ ...form, defaultLocale: code })}
                disabled={!canEdit}
              />
            </Field>
          </FieldGrid>
        </WorkspacePanel>

        <WorkspacePanel
          eyebrow="Contact"
          title="Contact details"
          description="Shown on receipts, invoices and customer-facing communications."
        >
          <div className="flex flex-col gap-5">
            <FieldGrid>
              <Field label="Contact email">
                <input
                  className={inputClassName}
                  type="email"
                  value={form.contactEmail}
                  onChange={(event) => setForm({ ...form, contactEmail: event.target.value })}
                  disabled={!canEdit}
                />
              </Field>
              <Field label="Contact phone">
                <input
                  className={inputClassName}
                  value={form.contactPhone}
                  onChange={(event) => setForm({ ...form, contactPhone: event.target.value })}
                  disabled={!canEdit}
                />
              </Field>
              <Field label="Website" span={2}>
                <input
                  className={inputClassName}
                  value={form.website}
                  onChange={(event) => setForm({ ...form, website: event.target.value })}
                  disabled={!canEdit}
                />
              </Field>
              <Field label="Internal notes" span={2}>
                <textarea
                  className={`${inputClassName} h-24 py-2`}
                  value={form.notes}
                  onChange={(event) => setForm({ ...form, notes: event.target.value })}
                  disabled={!canEdit}
                />
              </Field>
            </FieldGrid>

            {canEdit ? (
              <div className="flex justify-end">
                <Button type="submit" disabled={update.isPending || organization.isLoading}>
                  {update.isPending ? 'Saving…' : 'Save profile'}
                </Button>
              </div>
            ) : null}
          </div>
        </WorkspacePanel>
      </form>
    </WorkspacePage>
  )
}

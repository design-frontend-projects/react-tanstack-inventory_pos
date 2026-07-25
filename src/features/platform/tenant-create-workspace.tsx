'use client'

import * as React from 'react'
import { useNavigate } from '@tanstack/react-router'
import {
  DetailPage,
  DetailPageHeader,
} from '#/components/layout/detail-page'
import {
  WorkspaceEmptyState,
  WorkspacePanel,
} from '#/components/layout/workspace-page'
import { Button } from '#/components/ui/button'
import { Field, fieldInputClassName } from '#/components/forms/drawer-form'
import {
  getErrorMessage,
  notifyError,
  notifySuccess,
} from '#/lib/toast/toast-store'
import { usePlatformAccess } from '#/features/platform/use-platform-access'
import { usePlatTenantMutations } from '#/features/platform/use-plat-tenants'
import { tenantCreateSchema } from '#/features/platform/platform-validation'
import type { TenantCreateInput } from '#/features/platform/platform-validation'

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

const emptyForm = {
  name: '',
  slug: '',
  ownerEmail: '',
  country: '',
  defaultCurrency: '',
  defaultLocale: '' as '' | 'en' | 'ar',
  timezone: '',
  industry: '',
  contactEmail: '',
  contactPhone: '',
  website: '',
  taxNumber: '',
  registrationNumber: '',
  notes: '',
}

export function PlatformTenantCreateWorkspace() {
  const navigate = useNavigate()
  const { canPlatform } = usePlatformAccess()
  const { createTenant } = usePlatTenantMutations()
  const [form, setForm] = React.useState(emptyForm)
  const [slugTouched, setSlugTouched] = React.useState(false)
  const [validationError, setValidationError] = React.useState<string | null>(
    null,
  )

  if (!canPlatform('platform.tenant_create')) {
    return (
      <WorkspaceEmptyState
        title="Permission required"
        description="You do not have permission to create tenants."
      />
    )
  }

  const set =
    (key: keyof typeof emptyForm) =>
    (
      event: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) => {
      const value = event.target.value
      setForm((previous) => ({
        ...previous,
        [key]: value,
        ...(key === 'name' && !slugTouched ? { slug: slugify(value) } : {}),
      }))
    }

  const submit = () => {
    setValidationError(null)
    const candidate: TenantCreateInput = {
      name: form.name.trim(),
      slug: form.slug.trim(),
      ownerEmail: form.ownerEmail.trim(),
      country: form.country.trim() || null,
      defaultCurrency: form.defaultCurrency.trim().toUpperCase() || null,
      defaultLocale: form.defaultLocale === '' ? null : form.defaultLocale,
      timezone: form.timezone.trim() || null,
      industry: form.industry.trim() || null,
      contactEmail: form.contactEmail.trim() || null,
      contactPhone: form.contactPhone.trim() || null,
      website: form.website.trim() || null,
      taxNumber: form.taxNumber.trim() || null,
      registrationNumber: form.registrationNumber.trim() || null,
      notes: form.notes.trim() || null,
    }
    const parsed = tenantCreateSchema.safeParse(candidate)

    if (!parsed.success) {
      setValidationError(
        parsed.error.issues
          .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
          .join(' · '),
      )
      return
    }

    createTenant.mutate(parsed.data, {
      onSuccess: (detail) => {
        notifySuccess(`Tenant "${detail.name}" created.`)
        void navigate({
          to: '/platform/tenants/$tenantId',
          params: { tenantId: detail.id },
        })
      },
      onError: (error) => notifyError(getErrorMessage(error)),
    })
  }

  return (
    <DetailPage
      header={
        <DetailPageHeader
          eyebrow="Tenant Management"
          title="Create tenant"
          description="Provision a new workspace. The default subscription plan and a trial are assigned automatically; the owner receives super admin access if their profile already exists."
          backTo="/platform/tenants"
          backLabel="All tenants"
        />
      }
    >
      <form
        className="flex flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <WorkspacePanel
          eyebrow="Identity"
          title="Workspace identity"
          description="Name, unique slug, and the owner who will manage the workspace."
        >
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Company name" required>
              <input
                required
                value={form.name}
                onChange={set('name')}
                className={fieldInputClassName}
                placeholder="Acme Retail LLC"
              />
            </Field>
            <Field label="Slug" required hint="Lowercase letters, digits, dashes">
              <input
                required
                value={form.slug}
                onChange={(event) => {
                  setSlugTouched(true)
                  set('slug')(event)
                }}
                className={fieldInputClassName}
                placeholder="acme-retail"
              />
            </Field>
            <Field
              label="Owner email"
              required
              hint="If no profile exists yet, ownership attaches after their first sign-in"
            >
              <input
                type="email"
                required
                value={form.ownerEmail}
                onChange={set('ownerEmail')}
                className={fieldInputClassName}
                placeholder="owner@company.com"
              />
            </Field>
            <Field label="Industry">
              <input
                value={form.industry}
                onChange={set('industry')}
                className={fieldInputClassName}
                placeholder="Retail, F&B, Services…"
              />
            </Field>
          </div>
        </WorkspacePanel>

        <WorkspacePanel
          eyebrow="Localization"
          title="Regional defaults"
          description="Defaults applied to the new workspace."
        >
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <Field label="Country">
              <input
                value={form.country}
                onChange={set('country')}
                className={fieldInputClassName}
              />
            </Field>
            <Field label="Currency" hint="3-letter code">
              <input
                value={form.defaultCurrency}
                onChange={set('defaultCurrency')}
                maxLength={3}
                className={fieldInputClassName}
                placeholder="USD"
              />
            </Field>
            <Field label="Language">
              <select
                value={form.defaultLocale}
                onChange={set('defaultLocale')}
                className={fieldInputClassName}
              >
                <option value="">—</option>
                <option value="en">English</option>
                <option value="ar">العربية</option>
              </select>
            </Field>
            <Field label="Timezone">
              <input
                value={form.timezone}
                onChange={set('timezone')}
                className={fieldInputClassName}
                placeholder="Africa/Cairo"
              />
            </Field>
          </div>
        </WorkspacePanel>

        <WorkspacePanel
          eyebrow="Registration"
          title="Company registration & contact"
          description="Optional legal and contact information."
        >
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <Field label="Tax number">
              <input
                value={form.taxNumber}
                onChange={set('taxNumber')}
                className={fieldInputClassName}
              />
            </Field>
            <Field label="Registration no.">
              <input
                value={form.registrationNumber}
                onChange={set('registrationNumber')}
                className={fieldInputClassName}
              />
            </Field>
            <Field label="Website">
              <input
                type="url"
                value={form.website}
                onChange={set('website')}
                className={fieldInputClassName}
                placeholder="https://"
              />
            </Field>
            <Field label="Contact email">
              <input
                type="email"
                value={form.contactEmail}
                onChange={set('contactEmail')}
                className={fieldInputClassName}
              />
            </Field>
            <Field label="Contact phone">
              <input
                value={form.contactPhone}
                onChange={set('contactPhone')}
                className={fieldInputClassName}
              />
            </Field>
          </div>
          <div className="mt-4">
            <Field label="Notes">
              <textarea
                value={form.notes}
                onChange={set('notes')}
                rows={3}
                className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm outline-none focus:border-primary/50"
              />
            </Field>
          </div>
        </WorkspacePanel>

        {validationError ? (
          <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {validationError}
          </p>
        ) : null}

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={createTenant.isPending}>
            {createTenant.isPending ? 'Creating…' : 'Create tenant'}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => void navigate({ to: '/platform/tenants' })}
          >
            Cancel
          </Button>
        </div>
      </form>
    </DetailPage>
  )
}

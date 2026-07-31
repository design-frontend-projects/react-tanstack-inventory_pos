import { ValidationError } from '#/server/auth/errors'
import { assertFound, lookupAudit } from '#/server/lookups/lookup-guards'
import * as geoRepo from '#/server/repos/lkp-geo-repo'
import * as referenceRepo from '#/server/repos/lkp-reference-repo'
import * as tenantRepo from '#/server/repos/tenant-repo'
import type { OrganizationWriteInput } from '#/features/lookups/validation'
import type { CurrentUserContext } from '#/types/auth'

// The tenant organization profile. Everything it writes is validated against
// the reference catalogs first, which is the whole point of spec 011: `country`
// and `timezone` used to be free-text boxes, so two workspaces could disagree
// on whether Egypt is "EG", "Egypt" or "مصر".

export interface TenantOrganization {
  id: string
  name: string
  slug: string
  activity: string | null
  industry: string | null
  country: string | null
  countryName: string | null
  defaultCurrency: string | null
  currencyName: string | null
  defaultLocale: string | null
  timezone: string | null
  taxNumber: string | null
  registrationNumber: string | null
  contactEmail: string | null
  contactPhone: string | null
  website: string | null
  logoUrl: string | null
  notes: string | null
  status: string
}

export async function getTenantOrganization(
  _context: CurrentUserContext,
  tenantId: string,
): Promise<TenantOrganization> {
  const tenant = assertFound(await tenantRepo.findTenantById(tenantId), 'Workspace not found.')

  // Resolve the display names alongside the codes so the screen can render
  // "🇪🇬 Egypt" without a second round-trip.
  const [country, currency] = await Promise.all([
    tenant.country ? geoRepo.findCountryByCode(tenant.country) : null,
    tenant.defaultCurrency ? referenceRepo.findCurrencyByCode(tenant.defaultCurrency) : null,
  ])

  return {
    id: tenant.id,
    name: tenant.name,
    slug: tenant.slug,
    activity: tenant.activity,
    industry: tenant.industry,
    country: tenant.country,
    countryName: country ? `${country.flagEmoji ?? ''} ${country.name}`.trim() : null,
    defaultCurrency: tenant.defaultCurrency,
    currencyName: currency ? `${currency.code} — ${currency.name}` : null,
    defaultLocale: tenant.defaultLocale,
    timezone: tenant.timezone,
    taxNumber: tenant.taxNumber,
    registrationNumber: tenant.registrationNumber,
    contactEmail: tenant.contactEmail,
    contactPhone: tenant.contactPhone,
    website: tenant.website,
    logoUrl: tenant.logoUrl,
    notes: tenant.notes,
    status: tenant.status,
  }
}

export async function updateTenantOrganization(
  context: CurrentUserContext,
  tenantId: string,
  input: OrganizationWriteInput,
): Promise<TenantOrganization> {
  // Validate every reference code before writing — a bad code here would break
  // every downstream address form and money formatter.
  if (input.country) {
    assertFound(
      await geoRepo.findCountryByCode(input.country),
      `"${input.country}" is not a known country code.`,
    )
  }

  if (input.defaultCurrency) {
    assertFound(
      await referenceRepo.findCurrencyByCode(input.defaultCurrency),
      `"${input.defaultCurrency}" is not a known currency code.`,
    )
  }

  if (input.timezone) {
    assertFound(
      await referenceRepo.findTimezoneByName(input.timezone),
      `"${input.timezone}" is not a known IANA timezone.`,
    )
  }

  if (input.defaultLocale) {
    const language = await referenceRepo.findLanguageByCode(input.defaultLocale)
    if (!language) {
      throw new ValidationError(`"${input.defaultLocale}" is not a known language code.`)
    }
    // A locale the app has no bundle for would render an untranslated UI, so it
    // is rejected here rather than silently falling back at runtime.
    if (!language.isAppLocale) {
      throw new ValidationError(
        `The app is not available in ${language.name} yet. Choose one of the supported languages.`,
      )
    }
  }

  await tenantRepo.updateTenantOrganization(tenantId, input)

  await lookupAudit(context, tenantId, 'tenant.update', 'tenant_account', tenantId, {
    fields: Object.keys(input).filter(
      (key) => input[key as keyof OrganizationWriteInput] !== undefined,
    ),
  })

  return getTenantOrganization(context, tenantId)
}

import { z } from 'zod'
import { LOOKUP_MODULE_KEYS } from '#/features/lookups/lookup-catalog'

// Zod schemas for every Lookup server-function input. Trust nothing from the
// client — the codes here end up in business columns and CSV exports.
//
// `typeCode` is validated by shape, not by an enum of the 342 catalog codes: a
// tenant may define its own types at runtime, and the resolver rejects an
// unknown code with a proper ValidationError anyway.

export const lookupTypeCodeSchema = z
  .string()
  .min(3)
  .max(80)
  .regex(/^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/, 'Type code must look like "module.name".')

export const lookupValueCodeSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(
    /^[a-z0-9][a-z0-9._-]*$/i,
    'Use letters, digits, dot, dash or underscore.',
  )

export const localeSchema = z.enum(['en', 'ar'])
export const moduleKeySchema = z.enum(LOOKUP_MODULE_KEYS)

const shortText = z.string().trim().max(200).nullish()
const longText = z.string().trim().max(2000).nullish()
const colorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-f]{3,8}$/i, 'Use a hex colour such as #e60023.')
  .nullish()

export const lookupCatalogFilterSchema = z.object({
  moduleKey: moduleKeySchema.optional(),
  search: z.string().trim().max(120).optional(),
  includeInactive: z.boolean().optional(),
})

export const lookupValuesQuerySchema = z.object({
  typeCode: lookupTypeCodeSchema,
  locale: localeSchema.optional(),
  includeInactive: z.boolean().optional(),
  includeHidden: z.boolean().optional(),
  discriminator: z.string().trim().max(120).nullish(),
})

export const lookupBundleQuerySchema = z.object({
  // Bounded so one request cannot fan out into an unbounded number of reads.
  typeCodes: z.array(lookupTypeCodeSchema).min(1).max(25),
  locale: localeSchema.optional(),
})

export const lookupValueWriteSchema = z.object({
  typeCode: lookupTypeCodeSchema,
  code: lookupValueCodeSchema,
  label: z.string().trim().min(1).max(200),
  labelAr: shortText,
  description: longText,
  color: colorSchema,
  parentId: z.string().uuid().nullish(),
  isDefault: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().optional(),
  metadata: z.record(z.string(), z.unknown()).nullish(),
})

export const lookupValueUpdateSchema = lookupValueWriteSchema
  .omit({ typeCode: true })
  .partial()

export const lookupOverrideSchema = z.object({
  typeCode: lookupTypeCodeSchema,
  targetId: z.string().uuid(),
  isHidden: z.boolean().optional(),
  isFavorite: z.boolean().optional(),
  labelOverride: shortText,
  labelArOverride: shortText,
  colorOverride: colorSchema,
  sortOrderOverride: z.number().int().min(0).max(9999).nullish(),
})

export const lookupOverrideClearSchema = z.object({
  typeCode: lookupTypeCodeSchema,
  targetId: z.string().uuid(),
})

export const lookupReorderSchema = z.object({
  typeCode: lookupTypeCodeSchema,
  entries: z
    .array(
      z.object({
        id: z.string().uuid(),
        isSystem: z.boolean(),
        sortOrder: z.number().int().min(0).max(9999),
      }),
    )
    .min(1)
    .max(500),
})

// 2 MB of CSV is ~40k rows — well past any sane reference list, and small
// enough that a single transaction stays healthy.
const csvSchema = z.string().min(1).max(2_000_000)

export const lookupImportSchema = z.object({
  typeCode: lookupTypeCodeSchema,
  csv: csvSchema,
  dryRun: z.boolean().optional(),
})

// --- geography ---------------------------------------------------------------

export const countryCodeSchema = z
  .string()
  .trim()
  .length(2)
  .regex(/^[A-Za-z]{2}$/, 'Use a 2-letter ISO country code.')

export const geoStateQuerySchema = z.object({
  countryCode: countryCodeSchema,
  locale: localeSchema.optional(),
  includeHidden: z.boolean().optional(),
})

export const geoCityQuerySchema = z.object({
  stateId: z.string().uuid().nullish(),
  countryCode: countryCodeSchema.optional(),
  search: z.string().trim().max(120).optional(),
  limit: z.number().int().min(1).max(200).optional(),
  locale: localeSchema.optional(),
  includeHidden: z.boolean().optional(),
})

export const geoAreaQuerySchema = z.object({
  cityId: z.string().uuid(),
  deliverableOnly: z.boolean().optional(),
  locale: localeSchema.optional(),
  includeHidden: z.boolean().optional(),
})

export const stateWriteSchema = z.object({
  countryCode: countryCodeSchema,
  code: lookupValueCodeSchema,
  name: z.string().trim().min(1).max(200),
  nameAr: shortText,
  type: z.string().trim().max(60).nullish(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().optional(),
})

export const cityWriteSchema = z.object({
  countryCode: countryCodeSchema,
  stateId: z.string().uuid().nullish(),
  code: lookupValueCodeSchema,
  name: z.string().trim().min(1).max(200),
  nameAr: shortText,
  postalCode: z.string().trim().max(20).nullish(),
  timezone: z.string().trim().max(100).nullish(),
  isCapital: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().optional(),
})

const money = z.number().min(0).max(9_999_999).nullish()

export const areaWriteSchema = z.object({
  cityId: z.string().uuid(),
  code: lookupValueCodeSchema,
  name: z.string().trim().min(1).max(200),
  nameAr: shortText,
  postalCode: z.string().trim().max(20).nullish(),
  deliveryFee: money,
  minOrderAmount: money,
  etaMinutes: z.number().int().min(0).max(10_080).nullish(),
  isDeliverable: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().optional(),
})

// --- tenant organization profile ---------------------------------------------

export const organizationWriteSchema = z.object({
  name: z.string().trim().min(2).max(200).optional(),
  activity: z.string().trim().max(80).nullish(),
  industry: z.string().trim().max(120).nullish(),
  country: countryCodeSchema.nullish(),
  defaultCurrency: z.string().trim().length(3).nullish(),
  defaultLocale: z.string().trim().max(10).nullish(),
  timezone: z.string().trim().max(100).nullish(),
  taxNumber: z.string().trim().max(60).nullish(),
  registrationNumber: z.string().trim().max(60).nullish(),
  contactEmail: z.email().max(200).nullish(),
  contactPhone: z.string().trim().max(40).nullish(),
  website: z.string().trim().max(200).nullish(),
  logoUrl: z.string().trim().max(500).nullish(),
  notes: longText,
})

export type OrganizationWriteInput = z.infer<typeof organizationWriteSchema>

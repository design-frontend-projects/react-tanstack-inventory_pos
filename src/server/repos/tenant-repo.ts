import { prisma } from '#/server/db/client'

function slugifyTenantName(tenantName: string) {
  return tenantName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

async function resolveUniqueTenantSlug(tenantName: string) {
  const slugifiedName = slugifyTenantName(tenantName)
  const baseSlug = slugifiedName.length > 0 ? slugifiedName : 'workspace'
  let slugCandidate = baseSlug
  let suffix = 1

  for (;;) {
    const existingTenant = await prisma.tenantAccount.findUnique({
      where: {
        slug: slugCandidate,
      },
      select: {
        id: true,
      },
    })

    if (!existingTenant) {
      return slugCandidate
    }

    suffix += 1
    slugCandidate = `${baseSlug}-${suffix}`
  }
}

export async function findTenantById(tenantId: string) {
  return prisma.tenantAccount.findUnique({
    where: {
      id: tenantId,
    },
  })
}

export async function createTenantAccount(input: {
  tenantName: string
  activity?: string | null
  activityOptionId?: string | null
  timezone?: string | null
  ownerProfileId?: string | null
}) {
  const slug = await resolveUniqueTenantSlug(input.tenantName)

  return prisma.tenantAccount.create({
    data: {
      name: input.tenantName.trim(),
      slug,
      activity: input.activity ?? null,
      activityOptionId: input.activityOptionId ?? null,
      timezone: input.timezone ?? null,
      ownerProfileId: input.ownerProfileId ?? null,
      status: 'ACTIVE',
    },
  })
}

// The tenant-facing organization profile (spec 011). These columns already
// existed but were only writable from the platform side; this is what backs
// /settings/organization. Deliberately separate from `updateTenantAccount`,
// which owns the onboarding/ownership fields.
export interface TenantOrganizationInput {
  name?: string
  activity?: string | null
  industry?: string | null
  country?: string | null
  defaultCurrency?: string | null
  defaultLocale?: string | null
  timezone?: string | null
  taxNumber?: string | null
  registrationNumber?: string | null
  contactEmail?: string | null
  contactPhone?: string | null
  website?: string | null
  logoUrl?: string | null
  notes?: string | null
}

export async function updateTenantOrganization(
  tenantId: string,
  input: TenantOrganizationInput
) {
  const { name, country, defaultCurrency, ...rest } = input
  const data: Record<string, unknown> = {}

  for (const [key, value] of Object.entries(rest)) {
    if (value !== undefined) {
      data[key] = value
    }
  }

  if (name !== undefined) {
    data.name = name.trim()
  }
  // ISO codes are stored uppercase so a join against lkp_countries /
  // lkp_currencies never misses on case alone.
  if (country !== undefined) {
    data.country = country ? country.toUpperCase() : null
  }
  if (defaultCurrency !== undefined) {
    data.defaultCurrency = defaultCurrency ? defaultCurrency.toUpperCase() : null
  }

  return prisma.tenantAccount.update({
    where: {
      id: tenantId,
    },
    data,
  })
}

export async function updateTenantAccount(
  tenantId: string,
  data: {
    name?: string
    activity?: string | null
    activityOptionId?: string | null
    timezone?: string | null
    ownerProfileId?: string | null
  }
) {
  return prisma.tenantAccount.update({
    where: {
      id: tenantId,
    },
    data: {
      ...(data.name ? { name: data.name.trim() } : {}),
      ...(data.activity !== undefined ? { activity: data.activity ?? null } : {}),
      ...(data.activityOptionId !== undefined
        ? { activityOptionId: data.activityOptionId ?? null }
        : {}),
      ...(data.timezone !== undefined ? { timezone: data.timezone ?? null } : {}),
      ...(data.ownerProfileId !== undefined
        ? { ownerProfileId: data.ownerProfileId ?? null }
        : {}),
    },
  })
}

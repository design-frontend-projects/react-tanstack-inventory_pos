import { describe, expect, it } from 'vitest'
import {
  tenantCreateSchema,
  tenantDomainCreateSchema,
  tenantLifecycleSchema,
  tenantListSchema,
} from '#/features/platform/platform-validation'

const validCreate = {
  name: 'Acme Retail',
  slug: 'acme-retail',
  ownerEmail: 'owner@acme.com',
}

describe('platform tenant validation', () => {
  it('accepts a minimal valid tenant', () => {
    const parsed = tenantCreateSchema.parse(validCreate)
    expect(parsed.slug).toBe('acme-retail')
    expect(parsed.planId ?? null).toBeNull()
  })

  it('rejects invalid slugs', () => {
    for (const slug of ['Acme', 'acme_retail', '-acme', 'acme-', 'a b']) {
      expect(
        tenantCreateSchema.safeParse({ ...validCreate, slug }).success,
        `slug "${slug}" should be rejected`,
      ).toBe(false)
    }
  })

  it('rejects invalid owner emails and currencies', () => {
    expect(
      tenantCreateSchema.safeParse({ ...validCreate, ownerEmail: 'nope' })
        .success,
    ).toBe(false)
    expect(
      tenantCreateSchema.safeParse({
        ...validCreate,
        defaultCurrency: 'USDX',
      }).success,
    ).toBe(false)
  })

  it('defaults and bounds list pagination', () => {
    const parsed = tenantListSchema.parse({})
    expect(parsed.page).toBe(1)
    expect(parsed.pageSize).toBe(25)
    expect(tenantListSchema.safeParse({ pageSize: 500 }).success).toBe(false)
  })

  it('constrains lifecycle actions to the known set', () => {
    expect(
      tenantLifecycleSchema.safeParse({
        tenantId: '4b4f0d68-3f0e-4f65-93a5-3d0dbb1f0000',
        action: 'suspend',
      }).success,
    ).toBe(true)
    expect(
      tenantLifecycleSchema.safeParse({
        tenantId: '4b4f0d68-3f0e-4f65-93a5-3d0dbb1f0000',
        action: 'obliterate',
      }).success,
    ).toBe(false)
  })

  it('validates domain names', () => {
    const base = { tenantId: '4b4f0d68-3f0e-4f65-93a5-3d0dbb1f0000' }
    expect(
      tenantDomainCreateSchema.safeParse({
        ...base,
        domain: 'pos.acme.com',
      }).success,
    ).toBe(true)
    expect(
      tenantDomainCreateSchema.safeParse({ ...base, domain: 'not a domain' })
        .success,
    ).toBe(false)
  })
})

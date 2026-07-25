import { createServerFn } from '@tanstack/react-start'
import {
  impersonationEndSchema,
  impersonationStartSchema,
  platformBaseSchema,
  tenantCreateSchema,
  tenantDomainCreateSchema,
  tenantDomainUpdateSchema,
  tenantIdSchema,
  tenantLifecycleSchema,
  tenantLimitOverrideSchema,
  tenantListSchema,
  tenantTransferSchema,
  tenantUpdateSchema,
} from '#/features/platform/platform-validation'
import { getCurrentUserContext } from '#/server/auth/session'
import { requirePlatformPermission } from '#/server/auth/platform-guard'
import {
  applyTenantLifecycleAction,
  createPlatformTenant,
  getPlatformTenantDetail,
  getTenantActivity,
  listPlatformTenants,
  manageTenantDomain,
  recomputeTenantUsage,
  setTenantLimitOverride,
  transferTenantOwnership,
  updatePlatformTenant,
} from '#/server/platform/tenant-service'
import {
  endImpersonation,
  startImpersonation,
} from '#/server/platform/impersonation-service'

// Platform tenant management RPC layer. Every handler resolves the caller's
// context from the access token and chains `requirePlatformPermission` — the
// platform security boundary (no tenantId pinning; these are cross-tenant).

async function resolvePlatformContext(
  data: { accessToken: string },
  permission: string | Array<string>,
) {
  return requirePlatformPermission(
    await getCurrentUserContext({ accessToken: data.accessToken }),
    permission,
  )
}

export const listPlatformTenantsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: tenantListSchema }))
  .handler(async ({ data }) => {
    await resolvePlatformContext(data, 'platform.tenant_view')
    return listPlatformTenants(data.input)
  })

export const getPlatformTenantDetailServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(platformBaseSchema.extend({ input: tenantIdSchema }))
  .handler(async ({ data }) => {
    await resolvePlatformContext(data, 'platform.tenant_view')
    return getPlatformTenantDetail(data.input.tenantId)
  })

export const createPlatformTenantServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: tenantCreateSchema }))
  .handler(async ({ data }) => {
    const context = await resolvePlatformContext(
      data,
      'platform.tenant_create',
    )
    return createPlatformTenant(context, data.input)
  })

export const updatePlatformTenantServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: tenantUpdateSchema }))
  .handler(async ({ data }) => {
    const context = await resolvePlatformContext(
      data,
      'platform.tenant_update',
    )
    return updatePlatformTenant(context, data.input)
  })

export const tenantLifecycleServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: tenantLifecycleSchema }))
  .handler(async ({ data }) => {
    const permissionByAction = {
      suspend: 'platform.tenant_suspend',
      activate: 'platform.tenant_suspend',
      archive: 'platform.tenant_archive',
      restore: 'platform.tenant_archive',
      delete: 'platform.tenant_delete',
    } as const
    const context = await resolvePlatformContext(
      data,
      permissionByAction[data.input.action],
    )
    return applyTenantLifecycleAction(context, data.input)
  })

export const transferTenantOwnershipServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(platformBaseSchema.extend({ input: tenantTransferSchema }))
  .handler(async ({ data }) => {
    const context = await resolvePlatformContext(
      data,
      'platform.tenant_transfer',
    )
    return transferTenantOwnership(context, data.input)
  })

export const setTenantLimitOverrideServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    platformBaseSchema.extend({ input: tenantLimitOverrideSchema }),
  )
  .handler(async ({ data }) => {
    const context = await resolvePlatformContext(
      data,
      'platform.tenant_update',
    )
    return setTenantLimitOverride(context, data.input)
  })

export const addTenantDomainServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    platformBaseSchema.extend({ input: tenantDomainCreateSchema }),
  )
  .handler(async ({ data }) => {
    const context = await resolvePlatformContext(
      data,
      'platform.tenant_update',
    )
    return manageTenantDomain(context, {
      kind: 'create',
      tenantId: data.input.tenantId,
      domain: data.input.domain,
      isPrimary: data.input.isPrimary,
    })
  })

export const updateTenantDomainServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    platformBaseSchema.extend({ input: tenantDomainUpdateSchema }),
  )
  .handler(async ({ data }) => {
    const context = await resolvePlatformContext(
      data,
      'platform.tenant_update',
    )
    return manageTenantDomain(context, {
      kind: 'update',
      domainId: data.input.domainId,
      action: data.input.action,
    })
  })

export const recomputeTenantUsageServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: tenantIdSchema }))
  .handler(async ({ data }) => {
    const context = await resolvePlatformContext(data, 'platform.tenant_view')
    return recomputeTenantUsage(context, data.input.tenantId)
  })

export const getTenantActivityServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: tenantIdSchema }))
  .handler(async ({ data }) => {
    await resolvePlatformContext(data, [
      'platform.tenant_view',
      'platform.audit_view',
    ])
    return getTenantActivity(data.input.tenantId)
  })

export const startImpersonationServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    platformBaseSchema.extend({ input: impersonationStartSchema }),
  )
  .handler(async ({ data }) => {
    const context = await resolvePlatformContext(
      data,
      'platform.tenant_impersonate',
    )
    return startImpersonation(context, data.input)
  })

export const endImpersonationServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: impersonationEndSchema }))
  .handler(async ({ data }) => {
    const context = await resolvePlatformContext(
      data,
      'platform.tenant_impersonate',
    )
    return endImpersonation(context, data.input)
  })

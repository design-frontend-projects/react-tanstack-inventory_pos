import { createServerFn } from '@tanstack/react-start'
import { lookupBase, resolveLookupContext } from '#/features/lookups/server-context'
import { organizationWriteSchema } from '#/features/lookups/validation'
import * as organizationService from '#/server/lookups/organization-service'

// The tenant's own organization profile — the screen that was missing until
// spec 011: country, currency, timezone, locale, industry and the legal /
// contact details. Gated on `tenant.view` / `tenant.update`, not `lookup.*`:
// this edits the workspace record, it just happens to be driven by lookups.

export const getTenantOrganizationServerFn = createServerFn({ method: 'POST' })
  .inputValidator(lookupBase)
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, 'tenant.view')
    return organizationService.getTenantOrganization(context, data.tenantId)
  })

export const updateTenantOrganizationServerFn = createServerFn({ method: 'POST' })
  .inputValidator(lookupBase.extend({ input: organizationWriteSchema }))
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, 'tenant.update')
    return organizationService.updateTenantOrganization(context, data.tenantId, data.input)
  })

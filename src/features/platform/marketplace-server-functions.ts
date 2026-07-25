import { createServerFn } from '@tanstack/react-start'
import {
  marketplaceModuleUpdateSchema,
  marketplaceTenantStatesSchema,
  platformBaseSchema,
  tenantModuleSetSchema,
} from '#/features/platform/platform-validation'
import { getCurrentUserContext } from '#/server/auth/session'
import { requirePlatformPermission } from '#/server/auth/platform-guard'
import {
  listMarketplaceModules,
  listTenantModuleStates,
  setTenantModuleState,
  updateMarketplaceModule,
} from '#/server/platform/marketplace-service'

async function resolveContext(
  data: { accessToken: string },
  permission: string,
) {
  return requirePlatformPermission(
    await getCurrentUserContext({ accessToken: data.accessToken }),
    permission,
  )
}

export const listMarketplaceModulesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema)
  .handler(async ({ data }) => {
    await resolveContext(data, 'platform.module_view')
    return listMarketplaceModules()
  })

export const updateMarketplaceModuleServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(
    platformBaseSchema.extend({ input: marketplaceModuleUpdateSchema }),
  )
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.module_manage')
    return updateMarketplaceModule(context, data.input)
  })

export const listTenantModuleStatesServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(
    platformBaseSchema.extend({ input: marketplaceTenantStatesSchema }),
  )
  .handler(async ({ data }) => {
    await resolveContext(data, 'platform.module_view')
    return listTenantModuleStates(data.input)
  })

export const setTenantModuleStateServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: tenantModuleSetSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.module_manage')
    return setTenantModuleState(context, data.input)
  })

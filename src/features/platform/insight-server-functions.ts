import { createServerFn } from '@tanstack/react-start'
import {
  apiKeyCreateSchema,
  apiKeyRevokeSchema,
  auditLogListSchema,
  ipRuleCreateSchema,
  ipRuleDeleteSchema,
  loginEventListSchema,
  platformBaseSchema,
  recordLoginEventSchema,
  reportRangeSchema,
  securityEventListSchema,
  securityEventResolveSchema,
} from '#/features/platform/platform-validation'
import { getCurrentUserContext } from '#/server/auth/session'
import { requirePlatformPermission } from '#/server/auth/platform-guard'
import { requireAuth } from '#/server/auth/tenant-guard'
import { getPlatformMonitoring } from '#/server/platform/monitoring-service'
import { getPlatformReports } from '#/server/platform/reports-service'
import {
  createApiKey,
  createIpRule,
  deleteIpRule,
  listApiKeys,
  listIpRules,
  listLoginEvents,
  listPlatformAuditLog,
  listSecurityEvents,
  recordLoginEvent,
  resolveSecurityEvent,
  revokeApiKey,
} from '#/server/platform/security-service'

// Server functions for monitoring, reports, security, and audit logs.

async function resolveContext(
  data: { accessToken: string },
  permission: string,
) {
  return requirePlatformPermission(
    await getCurrentUserContext({ accessToken: data.accessToken }),
    permission,
  )
}

export const getPlatformMonitoringServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema)
  .handler(async ({ data }) => {
    await resolveContext(data, 'platform.monitoring_view')
    return getPlatformMonitoring()
  })

export const getPlatformReportsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: reportRangeSchema }))
  .handler(async ({ data }) => {
    await resolveContext(data, 'platform.report_view')
    return getPlatformReports(data.input.months)
  })

// Login events are recorded by ANY authenticated user (tenant or platform) —
// this powers the platform login history without a separate auth webhook.
export const recordLoginEventServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: recordLoginEventSchema }))
  .handler(async ({ data }) => {
    const context = requireAuth(
      await getCurrentUserContext({ accessToken: data.accessToken }),
    )
    return recordLoginEvent(context, data.input)
  })

export const listLoginEventsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: loginEventListSchema }))
  .handler(async ({ data }) => {
    await resolveContext(data, 'platform.security_view')
    return listLoginEvents(data.input)
  })

export const listIpRulesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema)
  .handler(async ({ data }) => {
    await resolveContext(data, 'platform.security_view')
    return listIpRules()
  })

export const createIpRuleServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: ipRuleCreateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.security_manage')
    return createIpRule(context, data.input)
  })

export const deleteIpRuleServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: ipRuleDeleteSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.security_manage')
    return deleteIpRule(context, data.input)
  })

export const listApiKeysServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema)
  .handler(async ({ data }) => {
    await resolveContext(data, 'platform.security_view')
    return listApiKeys()
  })

export const createApiKeyServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: apiKeyCreateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.api_key_manage')
    return createApiKey(context, data.input)
  })

export const revokeApiKeyServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: apiKeyRevokeSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.api_key_manage')
    return revokeApiKey(context, data.input)
  })

export const listSecurityEventsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: securityEventListSchema }))
  .handler(async ({ data }) => {
    await resolveContext(data, 'platform.security_view')
    return listSecurityEvents(data.input)
  })

export const resolveSecurityEventServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    platformBaseSchema.extend({ input: securityEventResolveSchema }),
  )
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.security_manage')
    return resolveSecurityEvent(context, data.input)
  })

export const listPlatformAuditLogServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: auditLogListSchema }))
  .handler(async ({ data }) => {
    await resolveContext(data, 'platform.audit_view')
    return listPlatformAuditLog(data.input)
  })

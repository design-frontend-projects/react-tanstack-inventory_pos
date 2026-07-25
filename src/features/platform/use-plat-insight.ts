'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { platformPayload } from '#/features/platform/use-platform-base'
import type { AuditLogListInput } from '#/features/platform/platform-validation'
import {
  createApiKeyServerFn,
  createIpRuleServerFn,
  deleteIpRuleServerFn,
  getPlatformMonitoringServerFn,
  getPlatformReportsServerFn,
  listApiKeysServerFn,
  listIpRulesServerFn,
  listLoginEventsServerFn,
  listPlatformAuditLogServerFn,
  listSecurityEventsServerFn,
  resolveSecurityEventServerFn,
  revokeApiKeyServerFn,
} from '#/features/platform/insight-server-functions'

export type PlatMonitoringPayload = Awaited<
  ReturnType<typeof getPlatformMonitoringServerFn>
>
export type PlatReportsPayload = Awaited<
  ReturnType<typeof getPlatformReportsServerFn>
>
export type PlatLoginEventRow = Awaited<
  ReturnType<typeof listLoginEventsServerFn>
>['rows'][number]
export type PlatAuditLogRow = Awaited<
  ReturnType<typeof listPlatformAuditLogServerFn>
>['rows'][number]

export function usePlatMonitoring(enabled: boolean) {
  return useQuery({
    queryKey: ['plat-monitoring'],
    queryFn: async () =>
      getPlatformMonitoringServerFn({ data: await platformPayload() }),
    enabled,
    refetchInterval: 30_000,
  })
}

export function usePlatReports(months: number) {
  return useQuery({
    queryKey: ['plat-reports', months],
    queryFn: async () =>
      getPlatformReportsServerFn({
        data: { ...(await platformPayload()), input: { months } },
      }),
    placeholderData: (previous) => previous,
  })
}

export function usePlatLoginEvents(filters: {
  search?: string
  eventType?:
    | 'all'
    | 'sign_in'
    | 'sign_out'
    | 'failed'
    | 'password_reset'
    | 'forced_logout'
  page: number
  pageSize: number
}) {
  return useQuery({
    queryKey: ['plat-login-events', filters],
    queryFn: async () =>
      listLoginEventsServerFn({
        data: { ...(await platformPayload()), input: filters },
      }),
    placeholderData: (previous) => previous,
  })
}

export function usePlatIpRules() {
  return useQuery({
    queryKey: ['plat-ip-rules'],
    queryFn: async () =>
      listIpRulesServerFn({ data: await platformPayload() }),
  })
}

export function usePlatApiKeys() {
  return useQuery({
    queryKey: ['plat-api-keys'],
    queryFn: async () =>
      listApiKeysServerFn({ data: await platformPayload() }),
  })
}

export function usePlatSecurityEvents(filters: {
  severity?: 'all' | 'info' | 'warning' | 'critical'
  includeResolved: boolean
  page: number
  pageSize: number
}) {
  return useQuery({
    queryKey: ['plat-security-events', filters],
    queryFn: async () =>
      listSecurityEventsServerFn({
        data: { ...(await platformPayload()), input: filters },
      }),
    placeholderData: (previous) => previous,
  })
}

export function usePlatAuditLog(filters: AuditLogListInput) {
  return useQuery({
    queryKey: ['plat-audit-log', filters],
    queryFn: async () =>
      listPlatformAuditLogServerFn({
        data: { ...(await platformPayload()), input: filters },
      }),
    placeholderData: (previous) => previous,
  })
}

export function usePlatSecurityMutations() {
  const queryClient = useQueryClient()

  const createIpRule = useMutation({
    mutationFn: async (input: {
      type: 'allow' | 'block'
      cidr: string
      reason?: string | null
      expiresAt?: Date | null
    }) =>
      createIpRuleServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: (rules) => {
      queryClient.setQueryData(['plat-ip-rules'], rules)
    },
  })

  const deleteIpRule = useMutation({
    mutationFn: async (input: { ruleId: string }) =>
      deleteIpRuleServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: (rules) => {
      queryClient.setQueryData(['plat-ip-rules'], rules)
    },
  })

  const createApiKey = useMutation({
    mutationFn: async (input: {
      name: string
      scopes: Array<string>
      expiresInDays?: number | null
    }) =>
      createApiKeyServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: (result) => {
      queryClient.setQueryData(['plat-api-keys'], result.keys)
    },
  })

  const revokeApiKey = useMutation({
    mutationFn: async (input: { apiKeyId: string }) =>
      revokeApiKeyServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: (keys) => {
      queryClient.setQueryData(['plat-api-keys'], keys)
    },
  })

  const resolveEvent = useMutation({
    mutationFn: async (input: { eventId: string }) =>
      resolveSecurityEventServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['plat-security-events'],
      })
      void queryClient.invalidateQueries({ queryKey: ['plat-monitoring'] })
    },
  })

  return { createIpRule, deleteIpRule, createApiKey, revokeApiKey, resolveEvent }
}

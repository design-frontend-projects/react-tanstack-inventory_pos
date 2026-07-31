import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import { getCurrentUserContext } from '#/server/auth/session'
import {
  requirePermission,
  requireTenantAccess,
} from '#/server/auth/tenant-guard'
import * as shiftService from '#/server/pos/shift-service'
import { drawerCountSchema } from '#/features/pos/config-validation'
import {
  closeShiftSchema,
  openShiftSchema,
  reconcileSessionSchema,
  sessionFilterSchema,
  shiftReportFilterSchema,
} from '#/features/pos/shift-validation'
import type { CurrentUserContext } from '#/types/auth'

// Shift & cash management surface. Same guard chain as the rest of the POS:
// requireAuth -> requireTenantAccess -> requirePermission.

const base = z.object({
  accessToken: z.string().min(1),
  tenantId: z.string().uuid(),
})
const withSession = base.extend({ posSessionId: z.string().uuid() })

async function resolveContext(
  data: { accessToken: string; tenantId: string },
  permission: Array<string> | string,
): Promise<CurrentUserContext> {
  return requirePermission(
    requireTenantAccess(
      await getCurrentUserContext({
        accessToken: data.accessToken,
        tenantId: data.tenantId,
      }),
      data.tenantId,
    ),
    permission,
  )
}

// --- Lifecycle ---------------------------------------------------------------

export const openPosShiftServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: openShiftSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.session_manage')
    return shiftService.openShift(context, data.tenantId, data.input)
  })

export const closePosShiftServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: closeShiftSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.session_manage')
    return shiftService.closeShift(context, data.tenantId, data.input)
  })

// Signing off a cash variance is deliberately separate from closing the drawer.
export const reconcilePosSessionServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: reconcileSessionSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.approve_override')
    return shiftService.reconcileSession(
      context,
      data.tenantId,
      data.input.posSessionId,
      data.input.note,
    )
  })

// --- Drawer ------------------------------------------------------------------

export const submitPosDrawerCountServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: drawerCountSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.drawer_count')
    return shiftService.submitDrawerCount(context, data.tenantId, data.input)
  })

export const listPosDrawerCountsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(withSession)
  .handler(async ({ data }) => {
    await resolveContext(data, ['pos.sessions_view', 'pos.access'])
    return shiftService.listDrawerCounts(data.tenantId, data.posSessionId)
  })

export const getPosDrawerDenominationsServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(base.extend({ posRegisterId: z.string().uuid().nullish() }))
  .handler(async ({ data }) => {
    await resolveContext(data, 'pos.access')
    return shiftService.getDrawerDenominations(
      data.tenantId,
      data.posRegisterId,
    )
  })

// --- Reports -----------------------------------------------------------------

export const buildPosXReportServerFn = createServerFn({ method: 'POST' })
  .inputValidator(withSession)
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.shift_reports_view')
    return shiftService.buildXReport(context, data.tenantId, data.posSessionId)
  })

export const listPosShiftReportsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ filters: shiftReportFilterSchema.optional() }))
  .handler(async ({ data }) => {
    await resolveContext(data, 'pos.shift_reports_view')
    const filters = data.filters ?? {}
    return shiftService.listShiftReports(data.tenantId, {
      posSessionId: filters.posSessionId,
      posRegisterId: filters.posRegisterId,
      kind: filters.kind,
      from: filters.from ? new Date(filters.from) : undefined,
      to: filters.to ? new Date(filters.to) : undefined,
    })
  })

export const getPosShiftReportServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    await resolveContext(data, 'pos.shift_reports_view')
    return shiftService.getShiftReport(data.tenantId, data.id)
  })

// --- Sessions ----------------------------------------------------------------

export const listPosSessionsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ filters: sessionFilterSchema.optional() }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, [
      'pos.sessions_view',
      'pos.access',
    ])
    return shiftService.listSessions(context, data.tenantId, data.filters ?? {})
  })

export const getPosSessionDetailServerFn = createServerFn({ method: 'POST' })
  .inputValidator(withSession)
  .handler(async ({ data }) => {
    await resolveContext(data, ['pos.sessions_view', 'pos.access'])
    return shiftService.getSessionDetail(data.tenantId, data.posSessionId)
  })

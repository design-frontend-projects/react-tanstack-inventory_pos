import { z } from 'zod'

// Shift lifecycle inputs. Drawer counts and report kinds already have schemas in
// `config-validation.ts` (`drawerCountSchema`, `shiftReportSchema`); these cover
// the open/close/reconcile actions that had no client surface before.

const money = z
  .string()
  .regex(/^-?\d+(\.\d{1,6})?$/, 'Enter a valid amount')
  .max(24)

export const openShiftSchema = z.object({
  posRegisterId: z.string().uuid(),
  // Counted into the drawer at the start of the shift; the cashier is
  // accountable for it, so it is recorded as a cash movement too.
  openingFloat: money.optional(),
  warehouseId: z.string().uuid().nullish(),
  notes: z.string().max(400).nullish(),
})

export const closeShiftSchema = z.object({
  posSessionId: z.string().uuid(),
  notes: z.string().max(400).nullish(),
})

export const reconcileSessionSchema = z.object({
  posSessionId: z.string().uuid(),
  note: z.string().max(400).nullish(),
})

export const sessionFilterSchema = z.object({
  status: z.enum(['OPEN', 'CLOSED', 'RECONCILED']).optional(),
  posRegisterId: z.string().uuid().optional(),
})

export const shiftReportFilterSchema = z.object({
  posSessionId: z.string().uuid().optional(),
  posRegisterId: z.string().uuid().optional(),
  kind: z.enum(['X_REPORT', 'Z_REPORT', 'AMENDMENT']).optional(),
  from: z.string().datetime().nullish(),
  to: z.string().datetime().nullish(),
})

export type OpenShiftValues = z.infer<typeof openShiftSchema>
export type CloseShiftValues = z.infer<typeof closeShiftSchema>
export type SessionFilterValues = z.infer<typeof sessionFilterSchema>
export type ShiftReportFilterValues = z.infer<typeof shiftReportFilterSchema>

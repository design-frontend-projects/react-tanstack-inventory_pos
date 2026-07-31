import { createHash } from 'node:crypto'
import { dec } from '#/lib/money/decimal'
import { getEffectiveSettings } from '#/server/pos/config-service'
import { completeCheckout } from '#/server/pos/checkout-service'
import { comparePricedTotals } from '#/server/pos/price-cart-service'
import { recordAmendment } from '#/server/pos/shift-service'
import { serializeSyncLog } from '#/server/pos/pos-dto'
import * as opsRepo from '#/server/repos/pos-ops-repo'
import * as sessionRepo from '#/server/repos/pos-session-repo'
import type { PosSyncStatus } from '#/server/db/generated/prisma/client'
import type { CurrentUserContext } from '#/types/auth'

// Ingesting sales a till took while it could not reach the server.
//
// Two things make this safe rather than terrifying:
//
//  1. Idempotency. Every queued sale carries the key minted when its cart was
//     created, so a device that retries — or a supervisor who replays the batch
//     by hand — produces one sale, not several.
//
//  2. Re-pricing. The device computed a total with the catalogue it had cached;
//     the server prices the cart again with the truth. Within the tenant's
//     tolerance the difference is absorbed, because the customer has already
//     been charged and walked out. Beyond it, the sale still posts (the goods
//     are gone either way) but the variance is recorded for a human to look at
//     rather than being quietly written off.

export interface OfflineBatchItem {
  idempotencyKey: string
  kind: 'SALE' | 'CASH_MOVEMENT' | 'SESSION_CLOSE'
  clientCreatedAt: string
  payload: Record<string, unknown>
  clientTotals?: {
    subtotal: string
    discountTotal: string
    taxTotal: string
    grandTotal: string
  } | null
}

export interface SyncOutcome {
  idempotencyKey: string
  status: 'APPLIED' | 'DUPLICATE' | 'VARIANCE' | 'FAILED' | 'SKIPPED'
  saleId?: string | null
  variance?: Record<string, string> | null
  error?: string | null
}

export async function syncOfflineBatch(
  context: CurrentUserContext,
  tenantId: string,
  input: {
    registerId?: string | null
    deviceId: string
    items: ReadonlyArray<OfflineBatchItem>
  },
): Promise<{ outcomes: Array<SyncOutcome> }> {
  const settings = await getEffectiveSettings(
    tenantId,
    input.registerId ?? null,
  )
  const tolerance = dec(settings.offlinePriceToleranceAmount ?? 0)
  const outcomes: Array<SyncOutcome> = []

  for (const item of input.items) {
    // Recorded before anything is attempted, so a submission that never becomes
    // a sale still leaves a trace. A silently dropped offline sale is the worst
    // outcome available here.
    await opsRepo.recordSyncAttempt(tenantId, {
      idempotencyKey: item.idempotencyKey,
      posRegisterId: input.registerId ?? null,
      deviceId: input.deviceId,
      kind: item.kind,
      clientCreatedAt: new Date(item.clientCreatedAt),
      // Only a digest is retained: the full payload can carry customer detail,
      // and the sale itself is the record once it applies.
      payloadHash: createHash('sha256')
        .update(JSON.stringify(item.payload))
        .digest('hex'),
    })

    if (item.kind !== 'SALE') {
      // Cash movements and session closes replay through their own services;
      // this pass handles sales only.
      outcomes.push({ idempotencyKey: item.idempotencyKey, status: 'SKIPPED' })
      continue
    }

    try {
      const result = await completeCheckout(context, tenantId, {
        ...(item.payload as unknown as Parameters<typeof completeCheckout>[2]),
        idempotencyKey: item.idempotencyKey,
        originChannel: 'OFFLINE_REPLAY',
        clientCreatedAt: item.clientCreatedAt,
        // The goods physically left the shelf hours ago, so a negative balance
        // is the truth rather than an error to refuse.
        allowVariance: true,
      })

      const saleId = (result as { sale?: { id?: string } }).sale?.id ?? null
      const duplicate = (result as { duplicate?: boolean }).duplicate === true

      // The device priced this cart against a cached catalogue; the server has
      // now priced it against the truth. A difference inside the tenant's
      // tolerance is absorbed — the customer has already paid and left — and a
      // larger one is flagged for a human rather than written off.
      let variance: Record<string, string> | null = null
      let beyondTolerance = false

      if (item.clientTotals && !duplicate) {
        const serverTotals = (result as { sale?: Record<string, unknown> }).sale
        const comparison = comparePricedTotals(
          String(serverTotals?.grandTotal ?? '0'),
          item.clientTotals.grandTotal,
          tolerance.toString(),
        )
        beyondTolerance = !comparison.matches
        variance = {
          grandTotal: comparison.difference,
          clientGrandTotal: item.clientTotals.grandTotal,
          serverGrandTotal: String(serverTotals?.grandTotal ?? '0'),
        }
      }

      await opsRepo.resolveSyncAttempt(tenantId, item.idempotencyKey, {
        status: beyondTolerance ? 'VARIANCE' : 'APPLIED',
        resultSaleId: saleId,
        variance: variance ?? undefined,
      })

      // A sale that lands after its shift was closed off cannot change the Z
      // report — an amendment is raised instead.
      const sessionId = (item.payload as { posSessionId?: string | null })
        .posSessionId
      if (sessionId) {
        const session = await sessionRepo.findSessionById(tenantId, sessionId)
        if (session && session.status !== 'OPEN') {
          await recordAmendment(context, tenantId, sessionId)
        }
      }

      outcomes.push({
        idempotencyKey: item.idempotencyKey,
        status: duplicate
          ? 'DUPLICATE'
          : beyondTolerance
            ? 'VARIANCE'
            : 'APPLIED',
        saleId,
        variance,
      })
    } catch (cause) {
      const message =
        cause instanceof Error
          ? cause.message
          : 'Offline sale could not be applied'

      // `PosSyncStatus` has no FAILED member — a submission the server could not
      // apply is REJECTED, and the message is kept so it can be diagnosed.
      await opsRepo.resolveSyncAttempt(tenantId, item.idempotencyKey, {
        status: 'REJECTED',
        errorMessage: message.slice(0, 400),
      })

      outcomes.push({
        idempotencyKey: item.idempotencyKey,
        status: 'FAILED',
        error: message,
      })
    }
  }

  return { outcomes }
}

export async function listSyncLog(
  tenantId: string,
  filters: { status?: PosSyncStatus; posRegisterId?: string } = {},
) {
  const rows = await opsRepo.listSyncLog(tenantId, filters)
  return rows.map(serializeSyncLog)
}

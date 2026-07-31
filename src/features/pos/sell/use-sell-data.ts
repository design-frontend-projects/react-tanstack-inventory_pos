'use client'

import {
  getPosCatalogServerFn,
  resolvePosBarcodeServerFn,
  searchPosCustomersServerFn,
} from '#/features/pos/catalog-server-functions'
import {
  getEffectivePosSettingsServerFn,
  listPosRegistersServerFn,
  listPosPaymentMethodsServerFn,
  listParkedPosSalesServerFn,
} from '#/features/pos/config-server-functions'
import { getPosAvailabilityServerFn } from '#/features/pos/report-server-functions'
import { listPosSessionsServerFn } from '#/features/pos/shift-server-functions'
import {
  POS_KEYS,
  usePosQuery,
  usePosTenantId,
} from '#/features/pos/shared/use-pos-query'
import { getAccessToken } from '#/features/auth/browser-auth'

// Reads the sell screen depends on. Reference data (registers, payment methods,
// settings) is cached for minutes because it changes by configuration, not by
// transaction; the catalog is cached briefly so a price change reaches the till
// without a reload.

const REFERENCE_STALE_MS = 5 * 60 * 1000

export function usePosRegisters() {
  return usePosQuery(
    [POS_KEYS.registers],
    listPosRegistersServerFn,
    undefined,
    {
      staleTimeMs: REFERENCE_STALE_MS,
    },
  )
}

export function usePosPaymentMethods() {
  return usePosQuery(
    [POS_KEYS.paymentMethods],
    listPosPaymentMethodsServerFn,
    undefined,
    { staleTimeMs: REFERENCE_STALE_MS },
  )
}

export function useEffectivePosSettings(registerId: string | null) {
  return usePosQuery(
    [POS_KEYS.settings, registerId],
    getEffectivePosSettingsServerFn,
    { registerId },
    { staleTimeMs: REFERENCE_STALE_MS },
  )
}

export function usePosCatalog(input: {
  warehouseId: string | null
  registerId: string | null
  search?: string
  categoryId?: string | null
}) {
  return usePosQuery(
    [
      POS_KEYS.catalog,
      input.warehouseId,
      input.search ?? '',
      input.categoryId ?? '',
    ],
    getPosCatalogServerFn,
    {
      warehouseId: input.warehouseId,
      registerId: input.registerId,
      search: input.search || null,
      categoryId: input.categoryId ?? null,
    },
    { staleTimeMs: 60_000, enabled: Boolean(input.warehouseId) },
  )
}

export function usePosAvailability(
  warehouseId: string | null,
  productIds: Array<string>,
) {
  return usePosQuery(
    [POS_KEYS.availability, warehouseId, productIds.length],
    getPosAvailabilityServerFn,
    { warehouseId: warehouseId as string, productIds },
    {
      enabled: Boolean(warehouseId) && productIds.length > 0,
      staleTimeMs: 15_000,
    },
  )
}

export function useOpenPosSessions() {
  return usePosQuery(
    [POS_KEYS.sessions, 'open'],
    listPosSessionsServerFn,
    { filters: { status: 'OPEN' as const } },
    { staleTimeMs: 10_000 },
  )
}

export function useParkedSales() {
  return usePosQuery([POS_KEYS.parked], listParkedPosSalesServerFn, undefined, {
    staleTimeMs: 10_000,
  })
}

export function usePosCustomerSearch(search: string) {
  return usePosQuery(
    [POS_KEYS.customers, search],
    searchPosCustomersServerFn,
    { search },
    { enabled: search.trim().length >= 2, staleTimeMs: 30_000 },
  )
}

// Barcode resolution is a one-shot imperative call, not a query: a scan happens
// at an unpredictable moment and its result is consumed immediately.
export async function resolveBarcode(
  tenantId: string,
  barcode: string,
): Promise<{ productId: string; variantId: string | null } | null> {
  const accessToken = await getAccessToken()
  if (!accessToken) {
    throw new Error('Your session has expired. Sign in again.')
  }
  return resolvePosBarcodeServerFn({
    data: { accessToken, tenantId, barcode },
  })
}

export function usePosSellTenant(): string | null {
  return usePosTenantId()
}

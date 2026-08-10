import { NotFoundError, ValidationError } from '#/server/auth/errors'
import type { ResDeliveryPartner } from '#/server/db/generated/prisma/client'
import * as partnerRepo from '#/server/repos/res-delivery-partner-repo'
import type { CurrentUserContext } from '#/types/auth'

// Third-party delivery aggregators (Talabat, Uber Eats, ...). When a branch has
// no own fleet — or the fleet is saturated — the captain hands the order to a
// partner instead of a driver; the commission rate feeds channel reporting.

function serializePartner(row: ResDeliveryPartner) {
  return { ...row, commissionRate: row.commissionRate.toString() }
}

export async function listPartners(
  _context: CurrentUserContext,
  tenantId: string,
  input: { branchId?: string | null; includeInactive?: boolean } = {},
) {
  const rows = await partnerRepo.listPartners(tenantId, input)
  return rows.map(serializePartner)
}

export async function createPartner(
  _context: CurrentUserContext,
  tenantId: string,
  input: {
    branchId?: string | null
    code: string
    name: string
    phone?: string | null
    contactEmail?: string | null
    commissionRate?: string
  },
) {
  const partner = await partnerRepo.createPartner(tenantId, input)
  return serializePartner(partner)
}

export async function updatePartner(
  _context: CurrentUserContext,
  tenantId: string,
  input: {
    id: string
    name?: string
    phone?: string | null
    contactEmail?: string | null
    commissionRate?: string
    isActive?: boolean
  },
) {
  const { id, ...patch } = input
  const updated = await partnerRepo.updatePartner(tenantId, id, patch)
  if (!updated) {
    throw new NotFoundError('Delivery partner not found')
  }
  const partner = await partnerRepo.findPartnerById(tenantId, id)
  return partner ? serializePartner(partner) : null
}

export async function deactivatePartner(
  _context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const removed = await partnerRepo.softDeletePartner(tenantId, id)
  if (!removed) {
    throw new NotFoundError('Delivery partner not found')
  }
  return { ok: true }
}

export async function requireActivePartner(
  tenantId: string,
  partnerId: string,
): Promise<ResDeliveryPartner> {
  const partner = await partnerRepo.findPartnerById(tenantId, partnerId)
  if (!partner) {
    throw new NotFoundError('Delivery partner not found')
  }
  if (!partner.isActive) {
    throw new ValidationError('This delivery partner is inactive')
  }
  return partner
}

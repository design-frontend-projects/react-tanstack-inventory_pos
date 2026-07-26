import { prisma } from '#/server/db/client'
import type {
  PosPaperWidth,
  PosReasonScope,
  PosReceiptKind,
  PosTenderKind,
  Prisma,
} from '#/server/db/generated/prisma/client'
import type { PrismaClientLike } from '#/server/db/types'

// POS configuration and master data: settings, registers, devices, store
// profiles, tenders, reason codes, receipt templates, operator PINs.

// --- Settings ----------------------------------------------------------------

export function findSettings(
  tenantId: string,
  client: PrismaClientLike = prisma,
) {
  return client.posSettings.findFirst({ where: { tenantId } })
}

export async function upsertSettings(
  tenantId: string,
  data: Prisma.PosSettingsUncheckedUpdateInput,
  actorProfileId: string | null,
  client: PrismaClientLike = prisma,
) {
  const existing = await client.posSettings.findFirst({ where: { tenantId } })
  if (!existing) {
    return client.posSettings.create({
      data: {
        ...(data as Prisma.PosSettingsUncheckedCreateInput),
        tenantId,
        updatedByProfileId: actorProfileId,
      },
    })
  }
  return client.posSettings.update({
    where: { id: existing.id },
    data: {
      ...data,
      updatedByProfileId: actorProfileId,
      versionNumber: { increment: 1 },
    },
  })
}

// --- Registers & devices -----------------------------------------------------

export function listRegisters(
  tenantId: string,
  options: { includeInactive?: boolean } = {},
  client: PrismaClientLike = prisma,
) {
  return client.posRegister.findMany({
    where: {
      tenantId,
      deletedAt: null,
      ...(options.includeInactive ? {} : { isActive: true }),
    },
    include: { devices: { orderBy: { lastSeenAt: 'desc' }, take: 20 } },
    orderBy: [{ code: 'asc' }],
    take: 300,
  })
}

export function findRegisterById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.posRegister.findFirst({
    where: { id, tenantId, deletedAt: null },
    include: { devices: true },
  })
}

export function findRegisterByCode(
  tenantId: string,
  code: string,
  client: PrismaClientLike = prisma,
) {
  return client.posRegister.findFirst({
    where: { tenantId, code, deletedAt: null },
  })
}

export function createRegister(
  tenantId: string,
  input: {
    code: string
    name: string
    warehouseId: string
    locationId?: string | null
    defaultPriceListId?: string | null
    receiptTemplateId?: string | null
    settingsOverrides?: Prisma.InputJsonValue | null
  },
  client: PrismaClientLike = prisma,
) {
  return client.posRegister.create({
    data: {
      tenantId,
      code: input.code,
      name: input.name,
      warehouseId: input.warehouseId,
      locationId: input.locationId ?? null,
      defaultPriceListId: input.defaultPriceListId ?? null,
      receiptTemplateId: input.receiptTemplateId ?? null,
      settingsOverridesJson: input.settingsOverrides ?? undefined,
    },
  })
}

export function updateRegister(
  tenantId: string,
  id: string,
  data: Prisma.PosRegisterUncheckedUpdateInput,
  client: PrismaClientLike = prisma,
) {
  return client.posRegister.updateMany({ where: { id, tenantId }, data })
}

export function softDeleteRegister(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.posRegister.updateMany({
    where: { id, tenantId },
    data: { deletedAt: new Date(), isActive: false, status: 'RETIRED' },
  })
}

export function findDevice(
  tenantId: string,
  deviceId: string,
  client: PrismaClientLike = prisma,
) {
  return client.posDevice.findFirst({
    where: { tenantId, deviceId },
    include: { register: true },
  })
}

export async function upsertDevice(
  tenantId: string,
  input: {
    posRegisterId: string
    deviceId: string
    label?: string | null
    userAgent?: string | null
    appVersion?: string | null
    catalogVersion?: string | null
    pairedByProfileId?: string | null
  },
  client: PrismaClientLike = prisma,
) {
  const existing = await client.posDevice.findFirst({
    where: { tenantId, deviceId: input.deviceId },
  })
  if (existing) {
    return client.posDevice.update({
      where: { id: existing.id },
      data: {
        posRegisterId: input.posRegisterId,
        label: input.label ?? existing.label,
        userAgent: input.userAgent ?? existing.userAgent,
        appVersion: input.appVersion ?? existing.appVersion,
        catalogVersion: input.catalogVersion ?? existing.catalogVersion,
        lastSeenAt: new Date(),
      },
    })
  }
  return client.posDevice.create({
    data: {
      tenantId,
      posRegisterId: input.posRegisterId,
      deviceId: input.deviceId,
      label: input.label ?? null,
      userAgent: input.userAgent ?? null,
      appVersion: input.appVersion ?? null,
      catalogVersion: input.catalogVersion ?? null,
      pairedByProfileId: input.pairedByProfileId ?? null,
      lastSeenAt: new Date(),
    },
  })
}

export function setDeviceBlocked(
  tenantId: string,
  id: string,
  isBlocked: boolean,
  client: PrismaClientLike = prisma,
) {
  return client.posDevice.updateMany({ where: { id, tenantId }, data: { isBlocked } })
}

// --- Store profiles ----------------------------------------------------------

export function listStoreProfiles(
  tenantId: string,
  client: PrismaClientLike = prisma,
) {
  return client.posStoreProfile.findMany({ where: { tenantId }, take: 200 })
}

export function findStoreProfile(
  tenantId: string,
  warehouseId: string,
  client: PrismaClientLike = prisma,
) {
  return client.posStoreProfile.findFirst({ where: { tenantId, warehouseId } })
}

export async function upsertStoreProfile(
  tenantId: string,
  warehouseId: string,
  data: Omit<Prisma.PosStoreProfileUncheckedCreateInput, 'tenantId' | 'warehouseId'>,
  client: PrismaClientLike = prisma,
) {
  const existing = await client.posStoreProfile.findFirst({
    where: { tenantId, warehouseId },
  })
  if (existing) {
    return client.posStoreProfile.update({ where: { id: existing.id }, data })
  }
  return client.posStoreProfile.create({ data: { ...data, tenantId, warehouseId } })
}

// --- Payment methods ---------------------------------------------------------

export function listPaymentMethods(
  tenantId: string,
  options: { includeInactive?: boolean } = {},
  client: PrismaClientLike = prisma,
) {
  return client.posPaymentMethod.findMany({
    where: {
      tenantId,
      deletedAt: null,
      ...(options.includeInactive ? {} : { isActive: true }),
    },
    orderBy: [{ displayOrder: 'asc' }, { code: 'asc' }],
    take: 100,
  })
}

export function findPaymentMethodByCode(
  tenantId: string,
  code: string,
  client: PrismaClientLike = prisma,
) {
  return client.posPaymentMethod.findFirst({
    where: { tenantId, code, deletedAt: null },
  })
}

export function createPaymentMethod(
  tenantId: string,
  input: Omit<Prisma.PosPaymentMethodUncheckedCreateInput, 'tenantId'>,
  client: PrismaClientLike = prisma,
) {
  return client.posPaymentMethod.create({ data: { ...input, tenantId } })
}

export function updatePaymentMethod(
  tenantId: string,
  id: string,
  data: Prisma.PosPaymentMethodUncheckedUpdateInput,
  client: PrismaClientLike = prisma,
) {
  return client.posPaymentMethod.updateMany({ where: { id, tenantId }, data })
}

export function softDeletePaymentMethod(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.posPaymentMethod.updateMany({
    where: { id, tenantId },
    data: { deletedAt: new Date(), isActive: false },
  })
}

// --- Reason codes ------------------------------------------------------------

export function listReasonCodes(
  tenantId: string,
  options: { scope?: PosReasonScope; includeInactive?: boolean } = {},
  client: PrismaClientLike = prisma,
) {
  return client.posReasonCode.findMany({
    where: {
      tenantId,
      deletedAt: null,
      ...(options.scope ? { scope: options.scope } : {}),
      ...(options.includeInactive ? {} : { isActive: true }),
    },
    orderBy: [{ scope: 'asc' }, { displayOrder: 'asc' }, { code: 'asc' }],
    take: 400,
  })
}

export function findReasonCodeById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.posReasonCode.findFirst({ where: { id, tenantId, deletedAt: null } })
}

export function createReasonCode(
  tenantId: string,
  input: Omit<Prisma.PosReasonCodeUncheckedCreateInput, 'tenantId'>,
  client: PrismaClientLike = prisma,
) {
  return client.posReasonCode.create({ data: { ...input, tenantId } })
}

export function updateReasonCode(
  tenantId: string,
  id: string,
  data: Prisma.PosReasonCodeUncheckedUpdateInput,
  client: PrismaClientLike = prisma,
) {
  return client.posReasonCode.updateMany({ where: { id, tenantId }, data })
}

export function softDeleteReasonCode(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.posReasonCode.updateMany({
    where: { id, tenantId },
    data: { deletedAt: new Date(), isActive: false },
  })
}

// --- Receipt templates -------------------------------------------------------

export function listReceiptTemplates(
  tenantId: string,
  options: { kind?: PosReceiptKind } = {},
  client: PrismaClientLike = prisma,
) {
  return client.posReceiptTemplate.findMany({
    where: { tenantId, deletedAt: null, ...(options.kind ? { kind: options.kind } : {}) },
    orderBy: [{ kind: 'asc' }, { isDefault: 'desc' }, { code: 'asc' }],
    take: 100,
  })
}

export function findReceiptTemplateById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.posReceiptTemplate.findFirst({
    where: { id, tenantId, deletedAt: null },
  })
}

export function findDefaultReceiptTemplate(
  tenantId: string,
  kind: PosReceiptKind,
  client: PrismaClientLike = prisma,
) {
  return client.posReceiptTemplate.findFirst({
    where: { tenantId, kind, deletedAt: null, isActive: true },
    orderBy: { isDefault: 'desc' },
  })
}

export function createReceiptTemplate(
  tenantId: string,
  input: Omit<Prisma.PosReceiptTemplateUncheckedCreateInput, 'tenantId'>,
  client: PrismaClientLike = prisma,
) {
  return client.posReceiptTemplate.create({ data: { ...input, tenantId } })
}

export function updateReceiptTemplate(
  tenantId: string,
  id: string,
  data: Prisma.PosReceiptTemplateUncheckedUpdateInput,
  client: PrismaClientLike = prisma,
) {
  return client.posReceiptTemplate.updateMany({ where: { id, tenantId }, data })
}

// Only one default per kind, enforced here rather than by a partial unique index
// so switching the default is a single call rather than a delete/insert dance.
export async function setDefaultReceiptTemplate(
  tenantId: string,
  id: string,
  kind: PosReceiptKind,
  client: PrismaClientLike = prisma,
) {
  await client.posReceiptTemplate.updateMany({
    where: { tenantId, kind },
    data: { isDefault: false },
  })
  await client.posReceiptTemplate.updateMany({
    where: { id, tenantId },
    data: { isDefault: true },
  })
}

// --- Operator PINs -----------------------------------------------------------

export function findOperatorPin(
  tenantId: string,
  profileId: string,
  client: PrismaClientLike = prisma,
) {
  return client.posOperatorPin.findFirst({ where: { tenantId, profileId } })
}

export async function upsertOperatorPin(
  tenantId: string,
  profileId: string,
  pinHash: string,
  client: PrismaClientLike = prisma,
) {
  const existing = await client.posOperatorPin.findFirst({
    where: { tenantId, profileId },
  })
  if (existing) {
    return client.posOperatorPin.update({
      where: { id: existing.id },
      data: {
        pinHash,
        failedAttempts: 0,
        lockedUntil: null,
        rotatedAt: new Date(),
        isActive: true,
      },
    })
  }
  return client.posOperatorPin.create({
    data: { tenantId, profileId, pinHash, rotatedAt: new Date() },
  })
}

export function recordPinFailure(
  tenantId: string,
  id: string,
  lockedUntil: Date | null,
  client: PrismaClientLike = prisma,
) {
  return client.posOperatorPin.updateMany({
    where: { id, tenantId },
    data: { failedAttempts: { increment: 1 }, lockedUntil },
  })
}

export function resetPinFailures(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.posOperatorPin.updateMany({
    where: { id, tenantId },
    data: { failedAttempts: 0, lockedUntil: null },
  })
}

export function deactivateOperatorPin(
  tenantId: string,
  profileId: string,
  client: PrismaClientLike = prisma,
) {
  return client.posOperatorPin.updateMany({
    where: { tenantId, profileId },
    data: { isActive: false },
  })
}

export type { PosTenderKind, PosPaperWidth }

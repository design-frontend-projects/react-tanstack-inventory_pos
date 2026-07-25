import type { SettingUpdateInput } from '#/features/platform/platform-validation'
import type { PlatformUserContext } from '#/server/auth/platform-guard'
import { NotFoundError } from '#/server/auth/errors'
import { prisma } from '#/server/db/client'
import { Prisma } from '#/server/db/generated/prisma/client'
import { createAuditLog } from '#/server/repos/audit-log-repo'
import { PLATFORM_SETTING_GROUPS } from '#/features/platform/platform-catalog'

// Global platform settings. Secret values never leave the server: the client
// receives `hasValue` instead of the value itself.

function serializeSetting(setting: {
  id: string
  groupKey: string
  key: string
  value: unknown
  valueType: string
  isSecret: boolean
  description: string | null
  updatedAt: Date
}) {
  return {
    id: setting.id,
    groupKey: setting.groupKey,
    key: setting.key,
    valueType: setting.valueType.toLowerCase() as
      | 'string'
      | 'number'
      | 'boolean'
      | 'json'
      | 'secret',
    isSecret: setting.isSecret,
    description: setting.description,
    value: setting.isSecret ? null : (setting.value ?? null),
    hasValue: setting.isSecret
      ? setting.value !== null && setting.value !== undefined
      : undefined,
    updatedAt: setting.updatedAt.toISOString(),
  }
}

export type PlatSettingItem = ReturnType<typeof serializeSetting>

export async function listPlatformSettings() {
  const settings = await prisma.platSetting.findMany({
    orderBy: [{ groupKey: 'asc' }, { key: 'asc' }],
  })

  const groups = PLATFORM_SETTING_GROUPS.map((group) => ({
    key: group.key,
    name: group.name,
    description: group.description,
    icon: group.icon,
    settings: settings
      .filter((setting) => setting.groupKey === group.key)
      .map(serializeSetting),
  })).filter((group) => group.settings.length > 0)

  // Settings created outside the catalog still show up in a trailing group.
  const knownGroups = new Set(PLATFORM_SETTING_GROUPS.map((group) => group.key))
  const orphanSettings = settings.filter(
    (setting) => !knownGroups.has(setting.groupKey),
  )
  if (orphanSettings.length > 0) {
    groups.push({
      key: 'other',
      name: 'Other',
      description: 'Settings outside the standard groups.',
      icon: 'Settings',
      settings: orphanSettings.map(serializeSetting),
    })
  }

  return groups
}

export async function updatePlatformSetting(
  context: PlatformUserContext,
  input: SettingUpdateInput,
) {
  const setting = await prisma.platSetting.findFirst({
    where: { groupKey: input.groupKey, key: input.key },
  })
  if (!setting) {
    throw new NotFoundError('Setting not found.')
  }

  await prisma.$transaction(async (tx) => {
    await tx.platSetting.update({
      where: { id: setting.id },
      data: {
        value: input.value === null ? Prisma.JsonNull : input.value,
        updatedBy: context.profileId,
      },
    })

    // Secret values are never written into the audit trail.
    await createAuditLog(
      {
        tenantId: null,
        actorProfileId: context.profileId,
        actionKey: 'platform.settings_changed',
        entityType: 'plat_setting',
        entityId: setting.id,
        oldValues: {
          key: `${setting.groupKey}.${setting.key}`,
          value: setting.isSecret ? '(secret)' : (setting.value ?? null),
        },
        newValues: {
          value: setting.isSecret ? '(secret changed)' : input.value,
        },
      },
      tx,
    )
  })

  return listPlatformSettings()
}

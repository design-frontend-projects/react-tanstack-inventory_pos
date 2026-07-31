import { ConflictError, NotFoundError, ValidationError } from '#/server/auth/errors'
import { prisma } from '#/server/db/client'
import { createAuditLog } from '#/server/repos/audit-log-repo'
import type { CurrentUserContext } from '#/types/auth'
import type { PrismaClientLike } from '#/server/db/types'

// Service-layer helpers for the lookup module: audit shorthand, plus the rules
// that sit *behind* `requirePermission`. A user holding `lookup.manage` may
// still not add a member to a LOCKED type — the database column is an enum and
// would reject the value.

export function lookupAudit(
  context: CurrentUserContext,
  tenantId: string | null,
  actionKey: string,
  entityType: string,
  entityId: string,
  newValues?: Record<string, unknown> | null,
  client?: PrismaClientLike,
) {
  return createAuditLog(
    {
      tenantId,
      actorProfileId: context.profileId,
      actorEmail: context.email,
      actionKey,
      entityType,
      entityId,
      newValues: newValues ?? null,
    },
    client ?? prisma,
  )
}

export function assertFound<T>(value: T | null | undefined, message: string): T {
  if (value === null || value === undefined) {
    throw new NotFoundError(message)
  }

  return value
}

interface TypeConstraints {
  code: string
  name: string
  sourceKind: string
  allowTenantValues: boolean
  allowHide: boolean
  allowRename: boolean
}

// A tenant may only add values to a 'generic' type. 'enum' membership belongs
// to the Prisma enum; 'table'/'geo' values belong to the module that owns that
// table, and are added from that module's own screens.
export function assertTenantValuesAllowed(type: TypeConstraints): void {
  if (type.sourceKind !== 'generic' || !type.allowTenantValues) {
    throw new ConflictError(
      `"${type.name}" is a system list — its members are fixed. You can rename, reorder, recolour or hide them instead.`,
    )
  }
}

export function assertHideAllowed(type: TypeConstraints): void {
  if (!type.allowHide) {
    throw new ConflictError(`Values of "${type.name}" cannot be hidden.`)
  }
}

export function assertRenameAllowed(type: TypeConstraints): void {
  if (!type.allowRename) {
    throw new ConflictError(`Values of "${type.name}" cannot be renamed.`)
  }
}

// Codes are stored in business columns and referenced from imports, so they
// have to stay URL- and CSV-safe.
const CODE_PATTERN = /^[a-z0-9][a-z0-9._-]*$/

export function normalizeCode(raw: string, label: string): string {
  const code = raw.trim().toLowerCase()

  if (code === '' || !CODE_PATTERN.test(code)) {
    throw new ValidationError(
      `"${raw}" is not a valid ${label} code. Use lowercase letters, digits, dot, dash or underscore.`,
    )
  }

  return code
}

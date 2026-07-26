import { ForbiddenError, NotFoundError } from '#/server/auth/errors'
import { prisma } from '#/server/db/client'
import { createAuditLog } from '#/server/repos/audit-log-repo'
import * as setupRepo from '#/server/repos/school-setup-repo'
import * as staffRepo from '#/server/repos/school-staff-repo'
import type { CurrentUserContext } from '#/types/auth'
import type { PrismaClientLike } from '#/server/db/types'

// Cross-cutting service helpers for the School module: audit shorthand, the
// current academic-year/campus resolver, and the teacher scope check that sits
// *behind* `requirePermission` — a teacher holding `school.grades.enter` may
// still only touch classes they are assigned to.

export function schoolAudit(
  context: CurrentUserContext,
  tenantId: string,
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

export interface SchoolScope {
  academicYearId: string
  academicYearStart: Date
  academicYearEnd: Date
  termId: string | null
  campusId: string
}

// Resolves the tenant's operating context once per request. Every list/report
// endpoint accepts explicit overrides and falls back to these defaults.
export async function resolveSchoolScope(
  tenantId: string,
  overrides: {
    academicYearId?: string
    termId?: string
    campusId?: string
  } = {},
  client: PrismaClientLike = prisma,
): Promise<SchoolScope> {
  const [year, term, campus] = await Promise.all([
    overrides.academicYearId
      ? setupRepo.findAcademicYearById(
          tenantId,
          overrides.academicYearId,
          client,
        )
      : setupRepo.findCurrentAcademicYear(tenantId, client),
    overrides.termId
      ? setupRepo.findTermById(tenantId, overrides.termId, client)
      : setupRepo.findCurrentTerm(tenantId, client),
    overrides.campusId
      ? setupRepo.findCampusById(tenantId, overrides.campusId, client)
      : setupRepo.findPrimaryCampus(tenantId, client),
  ])

  if (!year) {
    throw new NotFoundError(
      'No academic year is set as current. Open School Setup to create one.',
    )
  }
  if (!campus) {
    throw new NotFoundError(
      'No campus is configured. Open School Setup to create one.',
    )
  }

  return {
    academicYearId: year.id,
    academicYearStart: year.startDate,
    academicYearEnd: year.endDate,
    termId: term?.academicYearId === year.id ? term.id : null,
    campusId: campus.id,
  }
}

// Roles that see every class. Anything else must hold a teaching assignment for
// the section it is writing to.
const UNSCOPED_PERMISSIONS = [
  'school.setup.manage',
  'school.grades.publish',
  'school.hr.manage',
] as const

function hasUnscopedAccess(context: CurrentUserContext): boolean {
  return UNSCOPED_PERMISSIONS.some((permission) =>
    context.permissions.includes(permission),
  )
}

// Second-stage authorization for teachers: rejects grade entry / attendance
// marking outside the caller's own assignments. Coordinators and principals
// (who carry a manage/publish permission) bypass it.
export async function requireTeachingScope(
  context: CurrentUserContext,
  tenantId: string,
  args: {
    sectionId: string
    subjectId?: string | null
    capability: 'grades' | 'attendance'
  },
  client: PrismaClientLike = prisma,
): Promise<void> {
  if (hasUnscopedAccess(context)) {
    return
  }

  const staff = await staffRepo.findStaffProfileByProfileId(
    tenantId,
    context.profileId,
    client,
  )

  if (!staff) {
    throw new ForbiddenError(
      'Your account is not linked to a school staff profile.',
    )
  }

  const assignment = await staffRepo.findScopedAssignment(
    tenantId,
    {
      staffProfileId: staff.id,
      sectionId: args.sectionId,
      subjectId: args.subjectId ?? null,
      capability: args.capability,
    },
    client,
  )

  if (!assignment) {
    throw new ForbiddenError(
      args.capability === 'grades'
        ? 'You can only enter grades for classes and subjects assigned to you.'
        : 'You can only mark attendance for classes assigned to you.',
    )
  }
}

// The acting staff profile, when the caller has one. Used to stamp
// `takenByStaffId` / `enteredByStaffId` without failing for admin users.
export async function resolveActingStaffId(
  context: CurrentUserContext,
  tenantId: string,
  client: PrismaClientLike = prisma,
): Promise<string | null> {
  const staff = await staffRepo.findStaffProfileByProfileId(
    tenantId,
    context.profileId,
    client,
  )

  return staff?.id ?? null
}

export function assertFound<T>(
  value: T | null | undefined,
  message: string,
): T {
  if (value === null || value === undefined) {
    throw new NotFoundError(message)
  }

  return value
}

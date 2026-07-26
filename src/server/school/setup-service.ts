import { ConflictError, ValidationError } from '#/server/auth/errors'
import { prisma } from '#/server/db/client'
import * as configRepo from '#/server/repos/school-config-repo'
import * as setupRepo from '#/server/repos/school-setup-repo'
import { assertFound, schoolAudit } from '#/server/school/school-guards'
import { serializeRecord, serializeRecords } from '#/server/school/school-dto'
import type { JsonInput } from '#/server/school/school-dto'
import type { CurrentUserContext } from '#/types/auth'

// School setup service: the academic structure (profile → campus → year → term →
// grade → class → section → subject → room) plus the configurable layer
// (bell periods, calendar, grading scales, promotion rules).
//
// Structural business rules enforced here:
//   - a class belongs to one grade level and one campus, inside one academic year
//   - a section belongs to one class and cannot be over-subscribed
//   - exactly one academic year and one term may be flagged current
//   - term windows must sit inside their academic year window

function assertRange(start: Date, end: Date, label: string) {
  if (end.getTime() <= start.getTime()) {
    throw new ValidationError(`${label} end date must be after the start date.`)
  }
}

// --- Profile ----------------------------------------------------------------

export async function getSchoolProfile(
  _context: CurrentUserContext,
  tenantId: string,
) {
  const profile = await setupRepo.findProfile(tenantId)
  return profile ? serializeRecord(profile) : null
}

export type SchoolProfileInput = Omit<
  setupRepo.SchoolProfileWriteInput,
  'settings' | 'workingDays'
> & {
  settings?: Record<string, unknown>
  workingDays?: Array<number>
}

export async function saveSchoolProfile(
  context: CurrentUserContext,
  tenantId: string,
  input: SchoolProfileInput,
) {
  const profile = await setupRepo.upsertProfile(
    tenantId,
    {
      ...input,
      settings: input.settings as JsonInput | undefined,
      workingDays: input.workingDays as JsonInput | undefined,
    },
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.settings.manage',
    'school_tenant_profile',
    profile.id,
    { schoolName: profile.schoolName },
  )
  return serializeRecord(profile)
}

// --- Campuses ---------------------------------------------------------------

export async function listCampuses(
  _context: CurrentUserContext,
  tenantId: string,
  options: { includeInactive?: boolean } = {},
) {
  return serializeRecords(await setupRepo.listCampuses(tenantId, options))
}

export async function createCampus(
  context: CurrentUserContext,
  tenantId: string,
  input: setupRepo.CampusWriteInput,
) {
  const campus = await prisma.$transaction(async (tx) => {
    const created = await setupRepo.createCampus(
      tenantId,
      input,
      context.profileId,
      tx,
    )

    // The first campus is always primary; a later one only when asked.
    if (input.isPrimary) {
      await tx.schoolCampus.updateMany({
        where: { tenantId, deletedAt: null, id: { not: created.id } },
        data: { isPrimary: false },
      })
    }

    return created
  })

  await schoolAudit(
    context,
    tenantId,
    'school.setup.manage',
    'school_campus',
    campus.id,
    {
      code: campus.code,
    },
  )
  return serializeRecord(campus)
}

export async function updateCampus(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<setupRepo.CampusWriteInput>,
) {
  const campus = assertFound(
    await setupRepo.updateCampus(tenantId, id, input, context.profileId),
    'Campus not found.',
  )

  if (input.isPrimary) {
    await prisma.schoolCampus.updateMany({
      where: { tenantId, deletedAt: null, id: { not: id } },
      data: { isPrimary: false },
    })
  }

  await schoolAudit(
    context,
    tenantId,
    'school.setup.manage',
    'school_campus',
    id,
    {
      code: campus.code,
    },
  )
  return serializeRecord(campus)
}

export async function deleteCampus(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const classCount = await prisma.schoolClass.count({
    where: { tenantId, campusId: id, deletedAt: null },
  })
  if (classCount > 0) {
    throw new ConflictError(
      'This campus still has classes. Move or archive them first.',
    )
  }

  const removed = await setupRepo.softDeleteCampus(
    tenantId,
    id,
    context.profileId,
  )
  if (!removed) throw new ValidationError('Campus not found.')

  await schoolAudit(
    context,
    tenantId,
    'school.setup.manage',
    'school_campus',
    id,
    {
      deleted: true,
    },
  )
  return { id }
}

// --- Academic years + terms -------------------------------------------------

export async function listAcademicYears(
  _context: CurrentUserContext,
  tenantId: string,
) {
  return serializeRecords(await setupRepo.listAcademicYears(tenantId))
}

export async function createAcademicYear(
  context: CurrentUserContext,
  tenantId: string,
  input: setupRepo.AcademicYearWriteInput,
) {
  assertRange(input.startDate, input.endDate, 'Academic year')

  const year = await prisma.$transaction(async (tx) => {
    const created = await setupRepo.createAcademicYear(
      tenantId,
      input,
      context.profileId,
      tx,
    )
    if (input.isCurrent) {
      await setupRepo.clearCurrentAcademicYear(tenantId, created.id, tx)
    }
    return created
  })

  await schoolAudit(
    context,
    tenantId,
    'school.setup.manage',
    'school_academic_year',
    year.id,
    { code: year.code },
  )
  return serializeRecord(year)
}

export async function updateAcademicYear(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<setupRepo.AcademicYearWriteInput>,
) {
  if (input.startDate && input.endDate) {
    assertRange(input.startDate, input.endDate, 'Academic year')
  }

  const year = await prisma.$transaction(async (tx) => {
    const updated = assertFound(
      await setupRepo.updateAcademicYear(
        tenantId,
        id,
        input,
        context.profileId,
        tx,
      ),
      'Academic year not found.',
    )
    if (input.isCurrent) {
      await setupRepo.clearCurrentAcademicYear(tenantId, id, tx)
    }
    return updated
  })

  await schoolAudit(
    context,
    tenantId,
    'school.setup.manage',
    'school_academic_year',
    id,
    { code: year.code, isCurrent: year.isCurrent },
  )
  return serializeRecord(year)
}

export async function listTerms(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { academicYearId?: string } = {},
) {
  return serializeRecords(await setupRepo.listTerms(tenantId, filters))
}

export async function createTerm(
  context: CurrentUserContext,
  tenantId: string,
  input: setupRepo.TermWriteInput,
) {
  assertRange(input.startDate, input.endDate, 'Term')

  const year = assertFound(
    await setupRepo.findAcademicYearById(tenantId, input.academicYearId),
    'Academic year not found.',
  )
  if (input.startDate < year.startDate || input.endDate > year.endDate) {
    throw new ValidationError(
      'Term dates must fall inside the academic year window.',
    )
  }

  const term = await prisma.$transaction(async (tx) => {
    const created = await setupRepo.createTerm(
      tenantId,
      input,
      context.profileId,
      tx,
    )
    if (input.isCurrent) {
      await setupRepo.clearCurrentTerm(tenantId, created.id, tx)
    }
    return created
  })

  await schoolAudit(
    context,
    tenantId,
    'school.setup.manage',
    'school_term',
    term.id,
    {
      code: term.code,
    },
  )
  return serializeRecord(term)
}

export async function updateTerm(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<setupRepo.TermWriteInput>,
) {
  const term = await prisma.$transaction(async (tx) => {
    const updated = assertFound(
      await setupRepo.updateTerm(tenantId, id, input, context.profileId, tx),
      'Term not found.',
    )
    if (input.isCurrent) {
      await setupRepo.clearCurrentTerm(tenantId, id, tx)
    }
    return updated
  })

  await schoolAudit(
    context,
    tenantId,
    'school.setup.manage',
    'school_term',
    id,
    {
      code: term.code,
    },
  )
  return serializeRecord(term)
}

// --- Grade levels -----------------------------------------------------------

export async function listGradeLevels(
  _context: CurrentUserContext,
  tenantId: string,
  options: { includeInactive?: boolean } = {},
) {
  return serializeRecords(await setupRepo.listGradeLevels(tenantId, options))
}

export async function createGradeLevel(
  context: CurrentUserContext,
  tenantId: string,
  input: setupRepo.GradeLevelWriteInput,
) {
  const grade = await setupRepo.createGradeLevel(
    tenantId,
    input,
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.setup.manage',
    'school_grade_level',
    grade.id,
    { code: grade.code },
  )
  return serializeRecord(grade)
}

export async function updateGradeLevel(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<setupRepo.GradeLevelWriteInput>,
) {
  const grade = assertFound(
    await setupRepo.updateGradeLevel(tenantId, id, input, context.profileId),
    'Grade level not found.',
  )
  await schoolAudit(
    context,
    tenantId,
    'school.setup.manage',
    'school_grade_level',
    id,
    { code: grade.code },
  )
  return serializeRecord(grade)
}

export async function deleteGradeLevel(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const classCount = await prisma.schoolClass.count({
    where: { tenantId, gradeLevelId: id, deletedAt: null },
  })
  if (classCount > 0) {
    throw new ConflictError('This grade level still has classes.')
  }

  const removed = await setupRepo.softDeleteGradeLevel(
    tenantId,
    id,
    context.profileId,
  )
  if (!removed) throw new ValidationError('Grade level not found.')
  return { id }
}

// --- Classes + sections -----------------------------------------------------

export async function listClasses(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    academicYearId?: string
    campusId?: string
    gradeLevelId?: string
    includeInactive?: boolean
  } = {},
) {
  return serializeRecords(await setupRepo.listClasses(tenantId, filters))
}

export async function createClass(
  context: CurrentUserContext,
  tenantId: string,
  input: setupRepo.ClassWriteInput,
) {
  // A class must resolve to a live campus, grade level, and academic year.
  const [campus, grade, year] = await Promise.all([
    setupRepo.findCampusById(tenantId, input.campusId),
    setupRepo.findGradeLevelById(tenantId, input.gradeLevelId),
    setupRepo.findAcademicYearById(tenantId, input.academicYearId),
  ])
  assertFound(campus, 'Campus not found.')
  assertFound(grade, 'Grade level not found.')
  assertFound(year, 'Academic year not found.')

  const created = await setupRepo.createClass(
    tenantId,
    input,
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.setup.manage',
    'school_class',
    created.id,
    { code: created.code },
  )
  return serializeRecord(created)
}

export async function updateClass(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<setupRepo.ClassWriteInput>,
) {
  const updated = assertFound(
    await setupRepo.updateClass(tenantId, id, input, context.profileId),
    'Class not found.',
  )
  await schoolAudit(
    context,
    tenantId,
    'school.setup.manage',
    'school_class',
    id,
    {
      code: updated.code,
    },
  )
  return serializeRecord(updated)
}

export async function deleteClass(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const sectionCount = await prisma.schoolSection.count({
    where: { tenantId, classId: id, deletedAt: null },
  })
  if (sectionCount > 0) {
    throw new ConflictError('Remove the class sections first.')
  }

  const removed = await setupRepo.softDeleteClass(
    tenantId,
    id,
    context.profileId,
  )
  if (!removed) throw new ValidationError('Class not found.')
  return { id }
}

export async function listSections(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { classId?: string; includeInactive?: boolean } = {},
) {
  return serializeRecords(await setupRepo.listSections(tenantId, filters))
}

export async function createSection(
  context: CurrentUserContext,
  tenantId: string,
  input: setupRepo.SectionWriteInput,
) {
  assertFound(
    await setupRepo.findClassById(tenantId, input.classId),
    'Class not found.',
  )

  const created = await setupRepo.createSection(
    tenantId,
    input,
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.setup.manage',
    'school_section',
    created.id,
    { code: created.code },
  )
  return serializeRecord(created)
}

export async function updateSection(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<setupRepo.SectionWriteInput>,
) {
  const existing = assertFound(
    await setupRepo.findSectionById(tenantId, id),
    'Section not found.',
  )

  // Capacity may not be dropped below the students already placed there.
  if (input.capacity !== undefined && input.capacity !== null) {
    if (input.capacity < existing.enrolledCount) {
      throw new ValidationError(
        `Capacity cannot be below the ${existing.enrolledCount} students already enrolled.`,
      )
    }
  }

  const updated = assertFound(
    await setupRepo.updateSection(tenantId, id, input, context.profileId),
    'Section not found.',
  )
  await schoolAudit(
    context,
    tenantId,
    'school.setup.manage',
    'school_section',
    id,
    {
      code: updated.code,
    },
  )
  return serializeRecord(updated)
}

export async function deleteSection(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const section = assertFound(
    await setupRepo.findSectionById(tenantId, id),
    'Section not found.',
  )
  if (section.enrolledCount > 0) {
    throw new ConflictError(
      'This section still has enrolled students. Transfer them first.',
    )
  }

  await setupRepo.softDeleteSection(tenantId, id, context.profileId)
  return { id }
}

// --- Subjects + rooms -------------------------------------------------------

export async function listSubjects(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { gradeLevelId?: string; includeInactive?: boolean } = {},
) {
  return serializeRecords(await setupRepo.listSubjects(tenantId, filters))
}

export async function createSubject(
  context: CurrentUserContext,
  tenantId: string,
  input: setupRepo.SubjectWriteInput,
) {
  const created = await setupRepo.createSubject(
    tenantId,
    input,
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.setup.manage',
    'school_subject',
    created.id,
    { code: created.code },
  )
  return serializeRecord(created)
}

export async function updateSubject(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<setupRepo.SubjectWriteInput>,
) {
  const updated = assertFound(
    await setupRepo.updateSubject(tenantId, id, input, context.profileId),
    'Subject not found.',
  )
  await schoolAudit(
    context,
    tenantId,
    'school.setup.manage',
    'school_subject',
    id,
    {
      code: updated.code,
    },
  )
  return serializeRecord(updated)
}

export async function deleteSubject(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const slotCount = await prisma.schoolTimetable.count({
    where: { tenantId, subjectId: id, deletedAt: null, isActive: true },
  })
  if (slotCount > 0) {
    throw new ConflictError('This subject is still on the timetable.')
  }

  await setupRepo.softDeleteSubject(tenantId, id, context.profileId)
  return { id }
}

export async function listRooms(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { campusId?: string; includeInactive?: boolean } = {},
) {
  return serializeRecords(await setupRepo.listRooms(tenantId, filters))
}

export async function createRoom(
  context: CurrentUserContext,
  tenantId: string,
  input: setupRepo.RoomWriteInput,
) {
  const created = await setupRepo.createRoom(tenantId, input, context.profileId)
  await schoolAudit(
    context,
    tenantId,
    'school.setup.manage',
    'school_room',
    created.id,
    { code: created.code },
  )
  return serializeRecord(created)
}

export async function updateRoom(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<setupRepo.RoomWriteInput>,
) {
  const updated = assertFound(
    await setupRepo.updateRoom(tenantId, id, input, context.profileId),
    'Room not found.',
  )
  return serializeRecord(updated)
}

export async function deleteRoom(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  await setupRepo.softDeleteRoom(tenantId, id, context.profileId)
  return { id }
}

// --- Bell periods + calendar ------------------------------------------------

export async function listBellPeriods(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { campusId?: string; includeInactive?: boolean } = {},
) {
  return serializeRecords(await configRepo.listBellPeriods(tenantId, filters))
}

export type BellPeriodInput = Omit<
  configRepo.BellPeriodWriteInput,
  'appliesToDays'
> & { appliesToDays?: Array<number> }

export async function createBellPeriod(
  context: CurrentUserContext,
  tenantId: string,
  input: BellPeriodInput,
) {
  if (input.endTime <= input.startTime) {
    throw new ValidationError('Period end time must be after the start time.')
  }

  const created = await configRepo.createBellPeriod(
    tenantId,
    { ...input, appliesToDays: input.appliesToDays as JsonInput | undefined },
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.setup.manage',
    'school_bell_period',
    created.id,
    { code: created.code },
  )
  return serializeRecord(created)
}

export async function updateBellPeriod(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<BellPeriodInput>,
) {
  const updated = assertFound(
    await configRepo.updateBellPeriod(
      tenantId,
      id,
      { ...input, appliesToDays: input.appliesToDays as JsonInput | undefined },
      context.profileId,
    ),
    'Bell period not found.',
  )
  return serializeRecord(updated)
}

export async function deleteBellPeriod(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const slotCount = await prisma.schoolTimetable.count({
    where: { tenantId, bellPeriodId: id, deletedAt: null, isActive: true },
  })
  if (slotCount > 0) {
    throw new ConflictError('This period is still used by timetable slots.')
  }

  await configRepo.softDeleteBellPeriod(tenantId, id, context.profileId)
  return { id }
}

export async function listCalendarEvents(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    academicYearId?: string
    campusId?: string
    eventType?: string
    from?: Date
    to?: Date
  } = {},
) {
  return serializeRecords(
    await configRepo.listCalendarEvents(tenantId, filters),
  )
}

export async function createCalendarEvent(
  context: CurrentUserContext,
  tenantId: string,
  input: configRepo.CalendarEventWriteInput,
) {
  assertRange(input.startDate, new Date(input.endDate.getTime() + 1), 'Event')

  const created = await configRepo.createCalendarEvent(
    tenantId,
    input,
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.setup.manage',
    'school_calendar_event',
    created.id,
    { title: created.title, eventType: created.eventType },
  )
  return serializeRecord(created)
}

export async function updateCalendarEvent(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<configRepo.CalendarEventWriteInput>,
) {
  const updated = assertFound(
    await configRepo.updateCalendarEvent(
      tenantId,
      id,
      input,
      context.profileId,
    ),
    'Calendar event not found.',
  )
  return serializeRecord(updated)
}

export async function deleteCalendarEvent(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  await configRepo.softDeleteCalendarEvent(tenantId, id, context.profileId)
  return { id }
}

// --- Grading scales + promotion rules ---------------------------------------

export async function listGradingScales(
  _context: CurrentUserContext,
  tenantId: string,
) {
  const scales = await configRepo.listGradingScales(tenantId)
  const bands = await Promise.all(
    scales.map((scale) => configRepo.listGradingBands(tenantId, scale.id)),
  )

  return scales.map((scale, index) => ({
    ...serializeRecord(scale),
    bands: serializeRecords(bands[index]),
  }))
}

export async function createGradingScale(
  context: CurrentUserContext,
  tenantId: string,
  input: configRepo.GradingScaleWriteInput,
) {
  const created = await configRepo.createGradingScale(
    tenantId,
    input,
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.setup.manage',
    'school_grading_scale',
    created.id,
    { code: created.code },
  )
  return serializeRecord(created)
}

export async function updateGradingScale(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<configRepo.GradingScaleWriteInput>,
) {
  const updated = assertFound(
    await configRepo.updateGradingScale(tenantId, id, input, context.profileId),
    'Grading scale not found.',
  )
  return serializeRecord(updated)
}

export async function saveGradingBand(
  context: CurrentUserContext,
  tenantId: string,
  input: configRepo.GradingBandWriteInput,
) {
  const min = Number(input.minPercent)
  const max = Number(input.maxPercent)
  if (max < min) {
    throw new ValidationError('Band maximum must be at or above the minimum.')
  }

  const band = await configRepo.upsertGradingBand(
    tenantId,
    input,
    context.profileId,
  )
  return serializeRecord(band)
}

export async function deleteGradingBand(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  await configRepo.softDeleteGradingBand(tenantId, id, context.profileId)
  return { id }
}

export async function listPromotionRules(
  _context: CurrentUserContext,
  tenantId: string,
) {
  return serializeRecords(await configRepo.listPromotionRules(tenantId))
}

export async function createPromotionRule(
  context: CurrentUserContext,
  tenantId: string,
  input: configRepo.PromotionRuleWriteInput,
) {
  const created = await configRepo.createPromotionRule(
    tenantId,
    input,
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.setup.manage',
    'school_promotion_rule',
    created.id,
    { code: created.code },
  )
  return serializeRecord(created)
}

export async function updatePromotionRule(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<configRepo.PromotionRuleWriteInput>,
) {
  const updated = assertFound(
    await configRepo.updatePromotionRule(
      tenantId,
      id,
      input,
      context.profileId,
    ),
    'Promotion rule not found.',
  )
  return serializeRecord(updated)
}

export async function deletePromotionRule(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  await configRepo.softDeletePromotionRule(tenantId, id, context.profileId)
  return { id }
}

// Single round trip powering every setup screen's dropdowns.
export async function getSetupReferenceData(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { academicYearId?: string } = {},
) {
  const [
    campuses,
    years,
    terms,
    grades,
    classes,
    sections,
    subjects,
    rooms,
    periods,
  ] = await Promise.all([
    setupRepo.listCampuses(tenantId),
    setupRepo.listAcademicYears(tenantId),
    setupRepo.listTerms(tenantId, filters),
    setupRepo.listGradeLevels(tenantId),
    setupRepo.listClasses(tenantId, filters),
    setupRepo.listSections(tenantId),
    setupRepo.listSubjects(tenantId),
    setupRepo.listRooms(tenantId),
    configRepo.listBellPeriods(tenantId),
  ])

  return {
    campuses: serializeRecords(campuses),
    academicYears: serializeRecords(years),
    terms: serializeRecords(terms),
    gradeLevels: serializeRecords(grades),
    classes: serializeRecords(classes),
    sections: serializeRecords(sections),
    subjects: serializeRecords(subjects),
    rooms: serializeRecords(rooms),
    bellPeriods: serializeRecords(periods),
  }
}

import { ConflictError, ValidationError } from '#/server/auth/errors'
import * as academicsRepo from '#/server/repos/school-academics-repo'
import * as configRepo from '#/server/repos/school-config-repo'
import * as setupRepo from '#/server/repos/school-setup-repo'
import * as staffRepo from '#/server/repos/school-staff-repo'
import {
  serializeRecord,
  serializeRecords,
  startOfUtcDay,
} from '#/server/school/school-dto'
import {
  assertFound,
  requireTeachingScope,
  resolveActingStaffId,
  resolveSchoolScope,
  schoolAudit,
} from '#/server/school/school-guards'
import type { CurrentUserContext } from '#/types/auth'

// Timetable service: builds the weekly grid, blocks conflicts, and manages daily
// substitutions plus continuous assessments.
//
// Business rules enforced here:
//   - a section cannot hold two lessons in the same period
//   - a teacher cannot be scheduled for overlapping periods
//   - a room cannot be double-booked for the same period
//   - a substitute cannot cover two slots in the same period on the same date

export type ConflictDimension = 'section' | 'teacher' | 'room'

export interface SlotConflict {
  dimension: ConflictDimension
  timetableId: string
  message: string
}

// Classifies which dimension each colliding row clashed on so the UI can point
// at the offending teacher/room instead of a generic "conflict" message.
function classifyConflicts(
  candidate: {
    sectionId: string
    teacherStaffId?: string | null
    roomId?: string | null
  },
  rows: ReadonlyArray<{
    id: string
    sectionId: string
    teacherStaffId: string | null
    roomId: string | null
  }>,
): Array<SlotConflict> {
  const conflicts: Array<SlotConflict> = []

  for (const row of rows) {
    if (row.sectionId === candidate.sectionId) {
      conflicts.push({
        dimension: 'section',
        timetableId: row.id,
        message: 'This section already has a lesson in that period.',
      })
      continue
    }
    if (
      candidate.teacherStaffId &&
      row.teacherStaffId === candidate.teacherStaffId
    ) {
      conflicts.push({
        dimension: 'teacher',
        timetableId: row.id,
        message:
          'That teacher is already teaching another section in that period.',
      })
      continue
    }
    if (candidate.roomId && row.roomId === candidate.roomId) {
      conflicts.push({
        dimension: 'room',
        timetableId: row.id,
        message:
          'That room is already booked for another lesson in that period.',
      })
    }
  }

  return conflicts
}

async function detectConflicts(
  tenantId: string,
  candidate: {
    academicYearId: string
    termId?: string | null
    dayOfWeek: number
    bellPeriodId: string
    sectionId: string
    teacherStaffId?: string | null
    roomId?: string | null
  },
  exceptId?: string,
): Promise<Array<SlotConflict>> {
  const rows = await academicsRepo.findSlotConflicts(
    tenantId,
    candidate,
    exceptId,
  )
  return classifyConflicts(candidate, rows)
}

// Read-only conflict probe used by the timetable builder before it commits.
export async function checkSlotConflicts(
  _context: CurrentUserContext,
  tenantId: string,
  candidate: {
    academicYearId: string
    termId?: string | null
    dayOfWeek: number
    bellPeriodId: string
    sectionId: string
    teacherStaffId?: string | null
    roomId?: string | null
  },
  exceptId?: string,
) {
  return detectConflicts(tenantId, candidate, exceptId)
}

export async function listTimetable(
  _context: CurrentUserContext,
  tenantId: string,
  filters: academicsRepo.TimetableFilters = {},
) {
  const scope = await resolveSchoolScope(tenantId, {
    academicYearId: filters.academicYearId,
    termId: filters.termId,
  })

  const [slots, periods, subjects, sections, rooms, staff] = await Promise.all([
    academicsRepo.listTimetableSlots(tenantId, {
      ...filters,
      academicYearId: filters.academicYearId ?? scope.academicYearId,
    }),
    configRepo.listBellPeriods(tenantId),
    setupRepo.listSubjects(tenantId),
    setupRepo.listSections(tenantId),
    setupRepo.listRooms(tenantId),
    staffRepo.listStaffProfiles(tenantId, { isTeaching: true }, { take: 500 }),
  ])

  return {
    academicYearId: filters.academicYearId ?? scope.academicYearId,
    slots: serializeRecords(slots),
    bellPeriods: serializeRecords(periods),
    subjects: serializeRecords(subjects),
    sections: serializeRecords(sections),
    rooms: serializeRecords(rooms),
    teachers: serializeRecords(staff.rows),
  }
}

export async function createTimetableSlot(
  context: CurrentUserContext,
  tenantId: string,
  input: academicsRepo.TimetableWriteInput,
) {
  if (input.dayOfWeek < 0 || input.dayOfWeek > 6) {
    throw new ValidationError('Day of week must be between 0 (Sunday) and 6.')
  }
  if (input.endTime <= input.startTime) {
    throw new ValidationError('Slot end time must be after the start time.')
  }

  const conflicts = await detectConflicts(tenantId, input)
  if (conflicts.length > 0) {
    throw new ConflictError(conflicts[0].message)
  }

  const slot = await academicsRepo.createTimetableSlot(
    tenantId,
    input,
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.academics.manage',
    'school_timetable',
    slot.id,
    { sectionId: slot.sectionId, dayOfWeek: slot.dayOfWeek },
  )
  return serializeRecord(slot)
}

export async function updateTimetableSlot(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<academicsRepo.TimetableWriteInput> & { isActive?: boolean },
) {
  const existing = assertFound(
    await academicsRepo.findTimetableSlotById(tenantId, id),
    'Timetable slot not found.',
  )

  const candidate = {
    academicYearId: input.academicYearId ?? existing.academicYearId,
    termId: input.termId ?? existing.termId,
    dayOfWeek: input.dayOfWeek ?? existing.dayOfWeek,
    bellPeriodId: input.bellPeriodId ?? existing.bellPeriodId,
    sectionId: input.sectionId ?? existing.sectionId,
    teacherStaffId:
      input.teacherStaffId !== undefined
        ? input.teacherStaffId
        : existing.teacherStaffId,
    roomId: input.roomId !== undefined ? input.roomId : existing.roomId,
  }

  const conflicts = await detectConflicts(tenantId, candidate, id)
  if (conflicts.length > 0) {
    throw new ConflictError(conflicts[0].message)
  }

  const slot = assertFound(
    await academicsRepo.updateTimetableSlot(
      tenantId,
      id,
      input,
      context.profileId,
    ),
    'Timetable slot not found.',
  )
  await schoolAudit(
    context,
    tenantId,
    'school.academics.manage',
    'school_timetable',
    id,
    { sectionId: slot.sectionId, dayOfWeek: slot.dayOfWeek },
  )
  return serializeRecord(slot)
}

export async function deleteTimetableSlot(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const removed = await academicsRepo.softDeleteTimetableSlot(
    tenantId,
    id,
    context.profileId,
  )
  if (!removed) throw new ValidationError('Timetable slot not found.')
  return { id }
}

// Full-grid audit: every clash currently present in a year's timetable. Powers
// the conflict-checker screen after bulk edits or imports.
export async function auditTimetable(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { academicYearId?: string; termId?: string } = {},
) {
  const scope = await resolveSchoolScope(tenantId, filters)
  const slots = await academicsRepo.listTimetableSlots(tenantId, {
    academicYearId: filters.academicYearId ?? scope.academicYearId,
    termId: filters.termId,
  })

  const seen = new Map<string, string>()
  const conflicts: Array<{
    dimension: ConflictDimension
    slotId: string
    otherSlotId: string
    message: string
  }> = []

  const register = (
    key: string,
    slotId: string,
    dimension: ConflictDimension,
    message: string,
  ) => {
    const previous = seen.get(key)
    if (previous) {
      conflicts.push({ dimension, slotId, otherSlotId: previous, message })
      return
    }
    seen.set(key, slotId)
  }

  for (const slot of slots) {
    const period = `${slot.dayOfWeek}:${slot.bellPeriodId}`
    register(
      `section:${slot.sectionId}:${period}`,
      slot.id,
      'section',
      'Two lessons scheduled for the same section and period.',
    )
    if (slot.teacherStaffId) {
      register(
        `teacher:${slot.teacherStaffId}:${period}`,
        slot.id,
        'teacher',
        'Teacher is double-booked in this period.',
      )
    }
    if (slot.roomId) {
      register(
        `room:${slot.roomId}:${period}`,
        slot.id,
        'room',
        'Room is double-booked in this period.',
      )
    }
  }

  return { slotCount: slots.length, conflicts }
}

// --- Substitutions ----------------------------------------------------------

export async function listSubstitutions(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    from?: Date
    to?: Date
    substituteStaffId?: string
    statusCode?: string
  } = {},
) {
  const [rows, leave] = await Promise.all([
    academicsRepo.listSubstitutions(tenantId, filters),
    filters.from
      ? staffRepo.listApprovedLeaveOn(tenantId, startOfUtcDay(filters.from))
      : Promise.resolve([]),
  ])

  return {
    substitutions: serializeRecords(rows),
    // Approved leave on the day: the pool of lessons needing cover.
    staffOnLeave: serializeRecords(leave),
  }
}

export async function assignSubstitution(
  context: CurrentUserContext,
  tenantId: string,
  input: academicsRepo.SubstitutionWriteInput,
) {
  const slot = assertFound(
    await academicsRepo.findTimetableSlotById(tenantId, input.timetableId),
    'Timetable slot not found.',
  )
  const substituteDate = startOfUtcDay(input.substituteDate)

  const substitute = assertFound(
    await staffRepo.findStaffProfileById(tenantId, input.substituteStaffId),
    'Substitute teacher not found.',
  )
  if (substitute.statusCode !== 'active') {
    throw new ValidationError('The substitute teacher is not active.')
  }

  // A substitute must be free in that period: check both their own timetable
  // and any other cover they already accepted that day.
  const ownSlots = await academicsRepo.listTimetableSlots(tenantId, {
    academicYearId: slot.academicYearId,
    teacherStaffId: input.substituteStaffId,
    dayOfWeek: slot.dayOfWeek,
  })
  if (ownSlots.some((row) => row.bellPeriodId === slot.bellPeriodId)) {
    throw new ConflictError(
      'That teacher already has their own lesson in this period.',
    )
  }

  const samePeriodSlots = await academicsRepo.listTimetableSlots(tenantId, {
    academicYearId: slot.academicYearId,
    dayOfWeek: slot.dayOfWeek,
  })
  const samePeriodIds = samePeriodSlots
    .filter(
      (row) => row.bellPeriodId === slot.bellPeriodId && row.id !== slot.id,
    )
    .map((row) => row.id)

  if (samePeriodIds.length > 0) {
    const clash = await academicsRepo.findSubstituteClash(
      tenantId,
      input.substituteStaffId,
      substituteDate,
      samePeriodIds,
    )
    if (clash) {
      throw new ConflictError(
        'That teacher is already covering another lesson in this period.',
      )
    }
  }

  const substitution = await academicsRepo.upsertSubstitution(
    tenantId,
    {
      ...input,
      substituteDate,
      originalStaffId: input.originalStaffId ?? slot.teacherStaffId,
      roomId: input.roomId ?? slot.roomId,
    },
    context.profileId,
  )

  await schoolAudit(
    context,
    tenantId,
    'school.academics.manage',
    'school_timetable_substitution',
    substitution.id,
    {
      timetableId: input.timetableId,
      substituteStaffId: input.substituteStaffId,
      substituteDate: substituteDate.toISOString(),
    },
  )
  return serializeRecord(substitution)
}

export async function cancelSubstitution(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const updated = assertFound(
    await academicsRepo.updateSubstitution(
      tenantId,
      id,
      { statusCode: 'cancelled' },
      context.profileId,
    ),
    'Substitution not found.',
  )
  return serializeRecord(updated)
}

// --- Assessments ------------------------------------------------------------

export async function listAssessments(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    academicYearId?: string
    termId?: string
    sectionId?: string
    subjectId?: string
    teacherStaffId?: string
    statusCode?: string
    assessmentType?: string
  } = {},
) {
  return serializeRecords(
    await academicsRepo.listAssessments(tenantId, filters),
  )
}

export async function createAssessment(
  context: CurrentUserContext,
  tenantId: string,
  input: academicsRepo.AssessmentWriteInput,
) {
  await requireTeachingScope(context, tenantId, {
    sectionId: input.sectionId,
    subjectId: input.subjectId,
    capability: 'grades',
  })

  if (input.dueOn && input.assignedOn && input.dueOn < input.assignedOn) {
    throw new ValidationError(
      'The due date must not precede the assigned date.',
    )
  }

  const staffId =
    input.teacherStaffId ?? (await resolveActingStaffId(context, tenantId))

  const assessment = await academicsRepo.createAssessment(
    tenantId,
    { ...input, teacherStaffId: staffId },
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.academics.manage',
    'school_assessment',
    assessment.id,
    { code: assessment.code, sectionId: assessment.sectionId },
  )
  return serializeRecord(assessment)
}

export async function updateAssessment(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<academicsRepo.AssessmentWriteInput> & { statusCode?: string },
) {
  const existing = assertFound(
    await academicsRepo.findAssessmentById(tenantId, id),
    'Assessment not found.',
  )
  await requireTeachingScope(context, tenantId, {
    sectionId: existing.sectionId,
    subjectId: existing.subjectId,
    capability: 'grades',
  })

  const updated = assertFound(
    await academicsRepo.updateAssessment(
      tenantId,
      id,
      input,
      context.profileId,
    ),
    'Assessment not found.',
  )
  return serializeRecord(updated)
}

export async function deleteAssessment(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const existing = assertFound(
    await academicsRepo.findAssessmentById(tenantId, id),
    'Assessment not found.',
  )
  if (existing.marksEntered) {
    throw new ConflictError(
      'Marks have already been entered for this assessment.',
    )
  }

  await academicsRepo.softDeleteAssessment(tenantId, id, context.profileId)
  return { id }
}

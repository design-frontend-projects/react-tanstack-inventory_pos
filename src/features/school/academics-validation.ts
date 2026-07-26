import { z } from 'zod'
import {
  code,
  dayOfWeek,
  decimalInput,
  hhmm,
  isoDate,
  longText,
  name,
  optionalUuid,
  percent,
  shortText,
  uuid,
} from '#/features/school/validation'

// Zod schemas for attendance, the timetable, assessments, exams, grade entry,
// report cards, and promotion.

// --- Attendance -------------------------------------------------------------

export const attendanceStatus = z.enum([
  'present',
  'absent',
  'late',
  'excused',
  'half_day',
])

export const openSessionSchema = z.object({
  sectionId: uuid,
  sessionDate: isoDate,
  bellPeriodId: optionalUuid,
  subjectId: optionalUuid,
  sessionType: z.enum(['daily', 'period']).optional(),
  academicYearId: uuid.optional(),
  termId: uuid.optional(),
})

export const markAttendanceSchema = z.object({
  sessionId: uuid,
  marks: z
    .array(
      z.object({
        studentId: uuid,
        statusCode: attendanceStatus,
        minutesLate: z.coerce.number().int().min(0).max(600).nullish(),
        reasonCode: shortText,
        reason: longText,
      }),
    )
    .min(1)
    .max(200),
})

export const staffAttendanceSchema = z.object({
  staffProfileId: uuid,
  employeeId: optionalUuid,
  campusId: optionalUuid,
  attendanceDate: isoDate,
  statusCode: z.enum([
    'present',
    'absent',
    'late',
    'on_leave',
    'half_day',
    'holiday',
  ]),
  checkInAt: isoDate.nullish(),
  checkOutAt: isoDate.nullish(),
  minutesLate: z.coerce.number().int().min(0).max(600).nullish(),
  workedMinutes: z.coerce.number().int().min(0).max(1440).nullish(),
  leaveRequestId: optionalUuid,
  reason: longText,
})

export const attendanceExceptionSchema = z
  .object({
    studentId: optionalUuid,
    staffProfileId: optionalUuid,
    sectionId: optionalUuid,
    exceptionType: z
      .enum(['excused_absence', 'medical', 'travel', 'religious', 'other'])
      .optional(),
    fromDate: isoDate,
    toDate: isoDate,
    reasonCode: shortText,
    reason: longText,
    documentPath: shortText,
  })
  .refine((value) => value.toDate >= value.fromDate, {
    message: 'The end date must not precede the start date.',
    path: ['toDate'],
  })
  .refine((value) => value.studentId || value.staffProfileId, {
    message: 'Choose a student or a staff member.',
    path: ['studentId'],
  })

export const attendanceFiltersSchema = z.object({
  sectionId: uuid.optional(),
  classId: uuid.optional(),
  studentId: uuid.optional(),
  staffProfileId: uuid.optional(),
  statusCode: z.string().trim().max(32).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
})

// --- Timetable --------------------------------------------------------------

export const timetableSlotSchema = z
  .object({
    campusId: uuid,
    academicYearId: uuid,
    termId: optionalUuid,
    classId: uuid,
    sectionId: uuid,
    subjectId: uuid,
    teacherStaffId: optionalUuid,
    roomId: optionalUuid,
    bellPeriodId: uuid,
    dayOfWeek,
    startTime: hhmm,
    endTime: hhmm,
    effectiveFrom: isoDate.nullish(),
    effectiveTo: isoDate.nullish(),
    notes: longText,
  })
  .refine((value) => value.endTime > value.startTime, {
    message: 'The end time must be after the start time.',
    path: ['endTime'],
  })

export const timetableFiltersSchema = z.object({
  academicYearId: uuid.optional(),
  termId: uuid.optional(),
  campusId: uuid.optional(),
  classId: uuid.optional(),
  sectionId: uuid.optional(),
  teacherStaffId: uuid.optional(),
  roomId: uuid.optional(),
  subjectId: uuid.optional(),
  dayOfWeek: dayOfWeek.optional(),
})

export const conflictCheckSchema = z.object({
  academicYearId: uuid,
  termId: optionalUuid,
  dayOfWeek,
  bellPeriodId: uuid,
  sectionId: uuid,
  teacherStaffId: optionalUuid,
  roomId: optionalUuid,
  exceptId: uuid.optional(),
})

export const substitutionSchema = z.object({
  timetableId: uuid,
  substituteDate: isoDate,
  originalStaffId: optionalUuid,
  substituteStaffId: uuid,
  roomId: optionalUuid,
  reasonCode: shortText,
  reason: longText,
  leaveRequestId: optionalUuid,
})

// --- Assessments ------------------------------------------------------------

export const assessmentSchema = z.object({
  academicYearId: uuid,
  termId: optionalUuid,
  classId: optionalUuid,
  sectionId: uuid,
  subjectId: uuid,
  teacherStaffId: optionalUuid,
  code,
  title: name,
  assessmentType: z
    .enum(['assignment', 'quiz', 'project', 'practical', 'presentation'])
    .optional(),
  maxMark: decimalInput.optional(),
  passMark: decimalInput.optional(),
  weightPercent: decimalInput.optional(),
  assignedOn: isoDate.nullish(),
  dueOn: isoDate.nullish(),
  instructions: longText,
  attachmentPath: shortText,
})

// --- Exams ------------------------------------------------------------------

export const examSchema = z
  .object({
    campusId: uuid,
    academicYearId: uuid,
    termId: optionalUuid,
    gradeLevelId: optionalUuid,
    code,
    name,
    examType: z
      .enum(['midterm', 'final', 'unit', 'mock', 'entrance', 'other'])
      .optional(),
    gradingScaleId: optionalUuid,
    weightPercent: decimalInput.optional(),
    startDate: isoDate,
    endDate: isoDate,
    instructions: longText,
  })
  .refine((value) => value.endDate >= value.startDate, {
    message: 'The end date must not precede the start date.',
    path: ['endDate'],
  })

export const examSubjectSchema = z.object({
  examId: uuid,
  subjectId: uuid,
  classId: optionalUuid,
  sectionId: optionalUuid,
  roomId: optionalUuid,
  examDate: isoDate.nullish(),
  startTime: hhmm.nullish(),
  endTime: hhmm.nullish(),
  maxMark: decimalInput.optional(),
  passMark: decimalInput.optional(),
  weightPercent: decimalInput.optional(),
  invigilatorStaffId: optionalUuid,
})

export const gradeEntryRowsSchema = z.object({
  rows: z
    .array(
      z.object({
        studentId: uuid,
        obtainedMark: z.coerce.number().min(0).max(10_000).nullish(),
        isAbsent: z.boolean().optional(),
        isExempt: z.boolean().optional(),
        remark: longText,
      }),
    )
    .min(1)
    .max(200),
})

export const reportCardRemarksSchema = z.object({
  teacherRemark: longText,
  principalRemark: longText,
})

export const examFiltersSchema = z.object({
  academicYearId: uuid.optional(),
  termId: uuid.optional(),
  gradeLevelId: uuid.optional(),
  statusCode: z.string().trim().max(32).optional(),
  examType: z.string().trim().max(32).optional(),
})

export const reportCardFiltersSchema = z.object({
  examId: uuid.optional(),
  sectionId: uuid.optional(),
  studentId: uuid.optional(),
  academicYearId: uuid.optional(),
  statusCode: z.string().trim().max(32).optional(),
})

export const promotionOverrideSchema = z.object({
  decisionCode: z.enum([
    'promoted',
    'promoted_conditional',
    'retained',
    'pending',
  ]),
  toGradeLevelId: optionalUuid,
  toSectionId: optionalUuid,
  overrideReason: z.string().trim().min(3).max(1000),
})

export const evaluatePromotionsSchema = z.object({
  academicYearId: uuid.optional(),
  sectionId: uuid.optional(),
})

export const generateReportCardsSchema = z.object({
  examId: uuid,
  sectionId: uuid.optional(),
})

export const attendanceAnalyticsSchema = z.object({
  from: isoDate.optional(),
  to: isoDate.optional(),
  sectionId: uuid.optional(),
})

export const gradingWeightSchema = z.object({
  weightPercent: percent,
})

export type OpenSessionInput = z.infer<typeof openSessionSchema>
export type MarkAttendanceInput = z.infer<typeof markAttendanceSchema>
export type StaffAttendanceInput = z.infer<typeof staffAttendanceSchema>
export type AttendanceExceptionInput = z.infer<typeof attendanceExceptionSchema>
export type TimetableSlotInput = z.infer<typeof timetableSlotSchema>
export type SubstitutionInput = z.infer<typeof substitutionSchema>
export type AssessmentInput = z.infer<typeof assessmentSchema>
export type ExamInput = z.infer<typeof examSchema>
export type ExamSubjectInput = z.infer<typeof examSubjectSchema>
export type GradeEntryRowsInput = z.infer<typeof gradeEntryRowsSchema>
export type PromotionOverrideInput = z.infer<typeof promotionOverrideSchema>

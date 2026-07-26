import { z } from 'zod'

// Shared Zod primitives + School Setup schemas. Every school server function
// validates its input with these; nothing from the client is trusted.

export const uuid = z.string().uuid()
export const optionalUuid = uuid.nullish()
export const code = z.string().trim().min(1).max(32)
export const name = z.string().trim().min(1).max(160)
export const shortText = z.string().trim().max(255).nullish()
export const longText = z.string().trim().max(4000).nullish()
export const decimalInput = z.union([
  z.number(),
  z.string().regex(/^-?\d+(\.\d+)?$/, 'Enter a number'),
])
export const money = z.coerce.number().min(0).max(1_000_000_000)
export const percent = z.coerce.number().min(0).max(100)
export const hhmm = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24h)')
export const dayOfWeek = z.coerce.number().int().min(0).max(6)
export const isoDate = z.coerce.date()

export const paginationSchema = z.object({
  skip: z.coerce.number().int().min(0).optional(),
  take: z.coerce.number().int().min(1).max(200).optional(),
})

export const dateRangeSchema = z.object({
  from: isoDate.optional(),
  to: isoDate.optional(),
})

export const scopeSchema = z.object({
  academicYearId: uuid.optional(),
  termId: uuid.optional(),
  campusId: uuid.optional(),
})

// --- School profile ---------------------------------------------------------

export const schoolProfileSchema = z.object({
  schoolName: name,
  schoolNameAr: shortText,
  schoolType: z
    .enum([
      'k12',
      'kindergarten',
      'primary',
      'secondary',
      'international',
      'vocational',
      'religious',
    ])
    .optional(),
  curriculum: shortText,
  boardAffiliation: shortText,
  registrationNumber: shortText,
  principalStaffId: optionalUuid,
  email: z.string().trim().email().nullish(),
  phone: shortText,
  website: shortText,
  addressLine: shortText,
  city: shortText,
  country: shortText,
  logoPath: shortText,
  currencyCode: z.string().trim().length(3).optional(),
  weekStartDay: z.coerce.number().int().min(0).max(6).optional(),
  workingDays: z.array(dayOfWeek).max(7).optional(),
  gradingSystem: z.enum(['percentage', 'gpa', 'letter', 'points']).optional(),
  studentCodePrefix: z.string().trim().min(1).max(8).optional(),
})

// --- Campus -----------------------------------------------------------------

export const campusSchema = z.object({
  code,
  name,
  nameAr: shortText,
  campusType: z.enum(['main', 'branch', 'annex']).optional(),
  principalStaffId: optionalUuid,
  locationId: optionalUuid,
  addressLine: shortText,
  city: shortText,
  phone: shortText,
  email: z.string().trim().email().nullish(),
  timezone: z.string().trim().max(64).optional(),
  capacity: z.coerce.number().int().min(0).max(100_000).nullish(),
  isPrimary: z.boolean().optional(),
  isActive: z.boolean().optional(),
})

// --- Academic year + term ---------------------------------------------------

export const academicYearSchema = z
  .object({
    campusId: optionalUuid,
    code,
    name,
    startDate: isoDate,
    endDate: isoDate,
    statusCode: z.enum(['planning', 'active', 'closed']).optional(),
    isCurrent: z.boolean().optional(),
    resultsLocked: z.boolean().optional(),
  })
  .refine((value) => value.endDate > value.startDate, {
    message: 'The end date must be after the start date.',
    path: ['endDate'],
  })

export const termSchema = z
  .object({
    academicYearId: uuid,
    code,
    name,
    sequence: z.coerce.number().int().min(1).max(12).optional(),
    startDate: isoDate,
    endDate: isoDate,
    statusCode: z.enum(['planning', 'active', 'closed']).optional(),
    isCurrent: z.boolean().optional(),
    weightPercent: decimalInput.nullish(),
  })
  .refine((value) => value.endDate > value.startDate, {
    message: 'The end date must be after the start date.',
    path: ['endDate'],
  })

// --- Structure --------------------------------------------------------------

export const gradeLevelSchema = z.object({
  code,
  name,
  nameAr: shortText,
  stageCode: z
    .enum(['kindergarten', 'primary', 'middle', 'secondary', 'other'])
    .optional(),
  sequence: z.coerce.number().int().min(1).max(30).optional(),
  minAge: z.coerce.number().int().min(0).max(30).nullish(),
  maxAge: z.coerce.number().int().min(0).max(30).nullish(),
  isActive: z.boolean().optional(),
})

export const classSchema = z.object({
  campusId: uuid,
  gradeLevelId: uuid,
  academicYearId: uuid,
  code,
  name,
  capacity: z.coerce.number().int().min(0).max(500).nullish(),
  classTeacherStaffId: optionalUuid,
  statusCode: z.enum(['active', 'archived']).optional(),
  isActive: z.boolean().optional(),
})

export const sectionSchema = z.object({
  classId: uuid,
  roomId: optionalUuid,
  code,
  name,
  capacity: z.coerce.number().int().min(0).max(200).nullish(),
  classTeacherStaffId: optionalUuid,
  isActive: z.boolean().optional(),
})

export const subjectSchema = z.object({
  gradeLevelId: optionalUuid,
  departmentId: optionalUuid,
  code,
  name,
  nameAr: shortText,
  subjectType: z.enum(['core', 'elective', 'activity', 'language']).optional(),
  isElective: z.boolean().optional(),
  creditHours: decimalInput.nullish(),
  maxMark: decimalInput.optional(),
  passMark: decimalInput.optional(),
  weightPercent: decimalInput.nullish(),
  isActive: z.boolean().optional(),
})

export const roomSchema = z.object({
  campusId: uuid,
  code,
  name,
  roomType: z
    .enum(['classroom', 'lab', 'hall', 'library', 'office', 'clinic', 'other'])
    .optional(),
  floorLabel: shortText,
  building: shortText,
  capacity: z.coerce.number().int().min(0).max(2000).nullish(),
  isBookable: z.boolean().optional(),
  isActive: z.boolean().optional(),
})

// --- Configuration ----------------------------------------------------------

export const bellPeriodSchema = z
  .object({
    campusId: optionalUuid,
    code,
    name,
    sequence: z.coerce.number().int().min(1).max(30).optional(),
    startTime: hhmm,
    endTime: hhmm,
    periodType: z.enum(['lesson', 'break', 'assembly', 'activity']).optional(),
    appliesToDays: z.array(dayOfWeek).max(7).optional(),
    isInstructional: z.boolean().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => value.endTime > value.startTime, {
    message: 'The end time must be after the start time.',
    path: ['endTime'],
  })

export const calendarEventSchema = z
  .object({
    campusId: optionalUuid,
    academicYearId: optionalUuid,
    termId: optionalUuid,
    title: name,
    description: longText,
    eventType: z
      .enum(['holiday', 'exam', 'event', 'meeting', 'activity', 'break'])
      .optional(),
    startDate: isoDate,
    endDate: isoDate,
    isAllDay: z.boolean().optional(),
    isHoliday: z.boolean().optional(),
    audienceCode: z.enum(['all', 'students', 'staff', 'guardians']).optional(),
    colorHex: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/, 'Use a hex colour like #22c55e')
      .nullish(),
  })
  .refine((value) => value.endDate >= value.startDate, {
    message: 'The end date must not precede the start date.',
    path: ['endDate'],
  })

export const gradingScaleSchema = z.object({
  gradeLevelId: optionalUuid,
  code,
  name,
  scaleType: z.enum(['percentage', 'gpa', 'letter', 'points']).optional(),
  passMark: decimalInput.optional(),
  maxGpa: decimalInput.nullish(),
  roundingMode: z.enum(['half_up', 'half_down', 'floor', 'ceil']).optional(),
  decimalPlaces: z.coerce.number().int().min(0).max(4).optional(),
  isDefault: z.boolean().optional(),
  isActive: z.boolean().optional(),
})

export const gradingBandSchema = z
  .object({
    scaleId: uuid,
    gradeLabel: z.string().trim().min(1).max(8),
    minPercent: percent,
    maxPercent: percent,
    gpaPoint: decimalInput.nullish(),
    remark: shortText,
    isPassing: z.boolean().optional(),
    displayOrder: z.coerce.number().int().min(0).max(100).optional(),
  })
  .refine((value) => value.maxPercent >= value.minPercent, {
    message: 'The maximum must be at or above the minimum.',
    path: ['maxPercent'],
  })

export const promotionRuleSchema = z.object({
  gradeLevelId: optionalUuid,
  code,
  name,
  minAveragePercent: percent.optional(),
  minAttendancePercent: percent.optional(),
  maxFailedSubjects: z.coerce.number().int().min(0).max(20).optional(),
  allowConditional: z.boolean().optional(),
  requiresApproval: z.boolean().optional(),
  isActive: z.boolean().optional(),
})

// --- Onboarding -------------------------------------------------------------

export const provisionSchoolSchema = z.object({
  schoolName: name,
  schoolType: z
    .enum([
      'k12',
      'kindergarten',
      'primary',
      'secondary',
      'international',
      'vocational',
      'religious',
    ])
    .optional(),
  curriculum: shortText,
  currencyCode: z.string().trim().length(3).optional(),
  timezone: z.string().trim().max(64).optional(),
  campusName: shortText,
  campusCount: z.coerce.number().int().min(1).max(20).optional(),
  academicYearStart: isoDate.optional(),
  academicYearEnd: isoDate.optional(),
  termCount: z.coerce.number().int().min(1).max(6).optional(),
  gradeLevelCodes: z.array(code).max(30).optional(),
  enableFees: z.boolean().optional(),
  enableNotifications: z.boolean().optional(),
  optionalModules: z.array(z.string().trim().max(64)).max(10).optional(),
})

export const optionalModulesSchema = z.object({
  codes: z.array(z.string().trim().max(64)).max(10),
})

export type SchoolProfileInput = z.infer<typeof schoolProfileSchema>
export type CampusInput = z.infer<typeof campusSchema>
export type AcademicYearInput = z.infer<typeof academicYearSchema>
export type TermInput = z.infer<typeof termSchema>
export type GradeLevelInput = z.infer<typeof gradeLevelSchema>
export type ClassInput = z.infer<typeof classSchema>
export type SectionInput = z.infer<typeof sectionSchema>
export type SubjectInput = z.infer<typeof subjectSchema>
export type RoomInput = z.infer<typeof roomSchema>
export type BellPeriodInput = z.infer<typeof bellPeriodSchema>
export type CalendarEventInput = z.infer<typeof calendarEventSchema>
export type GradingScaleInput = z.infer<typeof gradingScaleSchema>
export type GradingBandInput = z.infer<typeof gradingBandSchema>
export type PromotionRuleInput = z.infer<typeof promotionRuleSchema>
export type ProvisionSchoolInput = z.infer<typeof provisionSchoolSchema>

import { z } from 'zod'
import {
  code,
  decimalInput,
  isoDate,
  longText,
  name,
  optionalUuid,
  shortText,
  uuid,
} from '#/features/school/validation'

// Zod schemas for admissions, the student master, guardians, and school staff.

const genderCode = z.enum(['male', 'female', 'other'])
const personName = z.string().trim().min(1).max(80)

// --- Admissions -------------------------------------------------------------

export const inquirySourceSchema = z.object({
  code,
  name,
  channelCode: z
    .enum(['direct', 'phone', 'web', 'referral', 'social', 'event', 'other'])
    .optional(),
  crmCampaignId: optionalUuid,
  displayOrder: z.coerce.number().int().min(0).max(500).optional(),
  isActive: z.boolean().optional(),
})

export const inquirySchema = z.object({
  campusId: optionalUuid,
  sourceId: optionalUuid,
  crmCustomerId: optionalUuid,
  guardianName: personName,
  guardianPhone: shortText,
  guardianEmail: z.string().trim().email().nullish(),
  studentName: personName,
  studentDateOfBirth: isoDate.nullish(),
  genderCode: genderCode.nullish(),
  gradeLevelId: optionalUuid,
  academicYearId: optionalUuid,
  statusCode: z
    .enum(['new', 'contacted', 'qualified', 'converted', 'lost'])
    .optional(),
  priorityCode: z.enum(['low', 'normal', 'high']).optional(),
  assignedStaffId: optionalUuid,
  followUpAt: isoDate.nullish(),
  notes: longText,
})

export const inquiryFiltersSchema = z.object({
  statusCode: z.string().trim().max(32).optional(),
  sourceId: uuid.optional(),
  gradeLevelId: uuid.optional(),
  academicYearId: uuid.optional(),
  assignedStaffId: uuid.optional(),
  search: z.string().trim().max(120).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
})

export const applicationSchema = z.object({
  campusId: uuid,
  inquiryId: optionalUuid,
  sourceId: optionalUuid,
  academicYearId: uuid,
  gradeLevelId: uuid,
  preferredSectionId: optionalUuid,
  firstName: personName,
  middleName: shortText,
  lastName: personName,
  nameAr: shortText,
  dateOfBirth: isoDate,
  genderCode,
  nationality: shortText,
  nationalId: shortText,
  bloodGroup: shortText,
  religion: shortText,
  previousSchool: shortText,
  applicationType: z.enum(['new', 'transfer_in', 'readmission']).optional(),
  guardianName: personName,
  guardianRelation: shortText,
  guardianPhone: shortText,
  guardianEmail: z.string().trim().email().nullish(),
  addressLine: shortText,
  city: shortText,
  formData: z.record(z.string(), z.unknown()).optional(),
})

export const applicationFiltersSchema = z.object({
  statusCode: z.string().trim().max(32).optional(),
  stageCode: z.string().trim().max(32).optional(),
  academicYearId: uuid.optional(),
  gradeLevelId: uuid.optional(),
  campusId: uuid.optional(),
  documentsVerified: z.boolean().optional(),
  search: z.string().trim().max(120).optional(),
})

export const applicationDecisionSchema = z.object({
  decision: z.enum(['accepted', 'rejected', 'waitlisted']),
  reason: longText,
})

export const applicationDocumentSchema = z.object({
  applicationId: uuid,
  documentType: z.string().trim().min(1).max(64),
  documentName: name,
  filePath: shortText,
  fileSizeBytes: z.coerce.number().int().min(0).nullish(),
  mimeType: shortText,
  isRequired: z.boolean().optional(),
  expiresAt: isoDate.nullish(),
})

export const documentVerificationSchema = z.object({
  isVerified: z.boolean(),
  rejectionReason: longText,
})

export const interviewSchema = z.object({
  applicationId: uuid,
  interviewType: z.enum(['parent', 'student', 'joint']).optional(),
  scheduledAt: isoDate,
  durationMinutes: z.coerce.number().int().min(5).max(240).optional(),
  roomId: optionalUuid,
  interviewerStaffId: optionalUuid,
  notes: longText,
})

export const interviewOutcomeSchema = z.object({
  statusCode: z
    .enum(['scheduled', 'completed', 'no_show', 'cancelled'])
    .optional(),
  outcomeCode: z.enum(['pass', 'fail', 'follow_up']).nullish(),
  score: decimalInput.nullish(),
  notes: longText,
})

export const admissionTestSchema = z.object({
  applicationId: uuid,
  testName: name,
  subjectId: optionalUuid,
  scheduledAt: isoDate,
  roomId: optionalUuid,
  invigilatorStaffId: optionalUuid,
  maxMark: decimalInput.optional(),
  passMark: decimalInput.optional(),
  notes: longText,
})

export const testResultSchema = z.object({
  obtainedMark: decimalInput,
  notes: longText,
})

export const enrollApplicantSchema = z.object({
  applicationId: uuid,
  classId: uuid,
  sectionId: uuid,
  enrolledOn: isoDate,
  rollNumber: shortText,
  feeStructureId: optionalUuid,
})

// --- Students ---------------------------------------------------------------

export const studentSchema = z.object({
  campusId: uuid,
  admissionNumber: shortText,
  profileId: optionalUuid,
  crmCustomerId: optionalUuid,
  firstName: personName,
  middleName: shortText,
  lastName: personName,
  nameAr: shortText,
  dateOfBirth: isoDate,
  genderCode,
  nationality: shortText,
  nationalId: shortText,
  bloodGroup: shortText,
  religion: shortText,
  photoPath: shortText,
  email: z.string().trim().email().nullish(),
  phone: shortText,
  addressLine: shortText,
  city: shortText,
  country: shortText,
  admissionDate: isoDate.nullish(),
  transportRequired: z.boolean().optional(),
  medicalAlert: shortText,
  notes: longText,
})

export const studentFiltersSchema = z.object({
  statusCode: z.string().trim().max(32).optional(),
  campusId: uuid.optional(),
  classId: uuid.optional(),
  sectionId: uuid.optional(),
  gradeLevelId: uuid.optional(),
  search: z.string().trim().max(120).optional(),
})

export const studentStatusSchema = z.object({
  statusCode: z.enum([
    'active',
    'inactive',
    'transferred',
    'withdrawn',
    'graduated',
  ]),
  reasonCode: shortText,
  reason: longText,
  effectiveOn: isoDate,
})

export const guardianSchema = z.object({
  guardianCode: shortText,
  profileId: optionalUuid,
  crmCustomerId: optionalUuid,
  firstName: personName,
  lastName: personName,
  nameAr: shortText,
  relationCode: z
    .enum(['father', 'mother', 'guardian', 'sibling', 'other'])
    .optional(),
  nationalId: shortText,
  occupation: shortText,
  employer: shortText,
  email: z.string().trim().email().nullish(),
  phone: shortText,
  altPhone: shortText,
  whatsappPhone: shortText,
  addressLine: shortText,
  city: shortText,
  preferredLanguage: z.enum(['en', 'ar']).optional(),
  preferredChannel: z.enum(['email', 'sms', 'whatsapp', 'in_app']).optional(),
  hasPortalAccess: z.boolean().optional(),
  isActive: z.boolean().optional(),
})

export const studentGuardianLinkSchema = z.object({
  studentId: uuid,
  guardianId: uuid,
  relationCode: z
    .enum(['father', 'mother', 'guardian', 'sibling', 'other'])
    .optional(),
  isPrimary: z.boolean().optional(),
  isEmergencyContact: z.boolean().optional(),
  isFeePayer: z.boolean().optional(),
  canPickup: z.boolean().optional(),
  receivesNotifications: z.boolean().optional(),
  priorityOrder: z.coerce.number().int().min(1).max(10).optional(),
})

export const studentDocumentSchema = z.object({
  studentId: uuid,
  documentType: z.string().trim().min(1).max(64),
  documentName: name,
  documentNumber: shortText,
  filePath: shortText,
  fileSizeBytes: z.coerce.number().int().min(0).nullish(),
  mimeType: shortText,
  issuedOn: isoDate.nullish(),
  expiresAt: isoDate.nullish(),
  isConfidential: z.boolean().optional(),
})

export const healthProfileSchema = z.object({
  bloodGroup: shortText,
  heightCm: decimalInput.nullish(),
  weightKg: decimalInput.nullish(),
  allergies: longText,
  chronicConditions: longText,
  medications: longText,
  disabilities: longText,
  dietaryRestrictions: longText,
  physicianName: shortText,
  physicianPhone: shortText,
  insuranceProvider: shortText,
  insuranceNumber: shortText,
  emergencyContactName: shortText,
  emergencyContactPhone: shortText,
  vaccinationStatus: shortText,
  lastCheckupOn: isoDate.nullish(),
  notes: longText,
})

export const studentTransferSchema = z.object({
  studentId: uuid,
  transferType: z.enum(['internal', 'campus', 'external']).optional(),
  fromCampusId: optionalUuid,
  toCampusId: optionalUuid,
  fromClassId: optionalUuid,
  toClassId: optionalUuid,
  fromSectionId: optionalUuid,
  toSectionId: optionalUuid,
  externalSchoolName: shortText,
  effectiveOn: isoDate,
  reason: longText,
  documentPath: shortText,
})

// --- Staff ------------------------------------------------------------------

export const staffProfileSchema = z.object({
  employeeId: optionalUuid,
  profileId: optionalUuid,
  campusId: optionalUuid,
  departmentId: optionalUuid,
  staffCode: code.optional(),
  firstName: personName,
  lastName: personName,
  nameAr: shortText,
  staffType: z
    .enum([
      'teacher',
      'administrator',
      'support',
      'librarian',
      'nurse',
      'driver',
      'security',
      'other',
    ])
    .optional(),
  designation: shortText,
  email: z.string().trim().email().nullish(),
  phone: shortText,
  photoPath: shortText,
  qualification: shortText,
  specialization: shortText,
  experienceYears: decimalInput.nullish(),
  joinedOn: isoDate.nullish(),
  isTeaching: z.boolean().optional(),
  maxWeeklyPeriods: z.coerce.number().int().min(0).max(60).nullish(),
  notes: longText,
})

export const staffFiltersSchema = z.object({
  staffType: z.string().trim().max(32).optional(),
  campusId: uuid.optional(),
  statusCode: z.string().trim().max(32).optional(),
  isTeaching: z.boolean().optional(),
  search: z.string().trim().max(120).optional(),
})

export const teacherAssignmentSchema = z.object({
  staffProfileId: uuid,
  academicYearId: uuid,
  termId: optionalUuid,
  classId: optionalUuid,
  sectionId: optionalUuid,
  subjectId: optionalUuid,
  assignmentType: z
    .enum(['subject_teacher', 'class_teacher', 'assistant', 'coordinator'])
    .optional(),
  weeklyPeriods: z.coerce.number().int().min(0).max(60).nullish(),
  isClassTeacher: z.boolean().optional(),
  canEnterGrades: z.boolean().optional(),
  canMarkAttendance: z.boolean().optional(),
  effectiveFrom: isoDate.nullish(),
  effectiveTo: isoDate.nullish(),
})

export const staffContractSchema = z.object({
  staffProfileId: uuid,
  employeeId: optionalUuid,
  contractNumber: code.optional(),
  contractType: z
    .enum(['permanent', 'fixed_term', 'part_time', 'visiting', 'probation'])
    .optional(),
  startDate: isoDate,
  endDate: isoDate.nullish(),
  probationEndDate: isoDate.nullish(),
  currencyCode: z.string().trim().length(3).optional(),
  baseSalary: decimalInput.nullish(),
  weeklyHours: decimalInput.nullish(),
  noticePeriodDays: z.coerce.number().int().min(0).max(365).nullish(),
  documentPath: shortText,
})

export const staffLeaveSchema = z.object({
  staffProfileId: uuid,
  employeeId: optionalUuid,
  leaveTypeCode: z.string().trim().min(1).max(32),
  fromDate: isoDate,
  toDate: isoDate,
  daysCount: z.coerce.number().min(0.5).max(365).optional(),
  reason: longText,
  documentPath: shortText,
})

export const decisionSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  reason: longText,
})

export const payrollSyncSchema = z.object({
  periodCode: z.string().trim().min(1).max(32),
  from: isoDate,
  to: isoDate,
})

export type InquiryInput = z.infer<typeof inquirySchema>
export type ApplicationInput = z.infer<typeof applicationSchema>
export type EnrollApplicantInput = z.infer<typeof enrollApplicantSchema>
export type StudentInput = z.infer<typeof studentSchema>
export type GuardianInput = z.infer<typeof guardianSchema>
export type StudentGuardianLinkInput = z.infer<typeof studentGuardianLinkSchema>
export type HealthProfileInput = z.infer<typeof healthProfileSchema>
export type StudentTransferInput = z.infer<typeof studentTransferSchema>
export type StaffProfileInput = z.infer<typeof staffProfileSchema>
export type TeacherAssignmentInput = z.infer<typeof teacherAssignmentSchema>
export type StaffContractInput = z.infer<typeof staffContractSchema>
export type StaffLeaveInput = z.infer<typeof staffLeaveSchema>

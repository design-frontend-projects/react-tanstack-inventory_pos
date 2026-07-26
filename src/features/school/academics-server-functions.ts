import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import * as attendanceService from '#/server/school/attendance-service'
import * as examService from '#/server/school/exam-service'
import * as timetableService from '#/server/school/timetable-service'
import {
  resolveSchoolContext,
  schoolBase,
  schoolWithId,
} from '#/features/school/server-context'
import {
  assessmentSchema,
  attendanceAnalyticsSchema,
  attendanceExceptionSchema,
  attendanceFiltersSchema,
  conflictCheckSchema,
  evaluatePromotionsSchema,
  examFiltersSchema,
  examSchema,
  examSubjectSchema,
  generateReportCardsSchema,
  gradeEntryRowsSchema,
  markAttendanceSchema,
  openSessionSchema,
  promotionOverrideSchema,
  reportCardFiltersSchema,
  reportCardRemarksSchema,
  staffAttendanceSchema,
  substitutionSchema,
  timetableFiltersSchema,
  timetableSlotSchema,
} from '#/features/school/academics-validation'
import { decisionSchema } from '#/features/school/people-validation'

// Server functions for attendance, the timetable, assessments, exams, grade
// entry, report cards, and promotion decisions.

const ATTENDANCE_VIEW = 'school.attendance.view'
const ATTENDANCE_MARK = 'school.attendance.mark'
const ACADEMICS_VIEW = 'school.academics.view'
const ACADEMICS_MANAGE = 'school.academics.manage'
const EXAMS_MANAGE = 'school.exams.manage'
const GRADES_ENTER = 'school.grades.enter'
const GRADES_PUBLISH = 'school.grades.publish'

// --- Attendance -------------------------------------------------------------

export const openAttendanceSessionServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: openSessionSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ATTENDANCE_MARK)
    return attendanceService.openSession(context, data.tenantId, data.input)
  })

export const markAttendanceServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: markAttendanceSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ATTENDANCE_MARK)
    return attendanceService.markAttendance(context, data.tenantId, data.input)
  })

export const lockAttendanceSessionServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ATTENDANCE_MARK)
    return attendanceService.lockSession(context, data.tenantId, data.id)
  })

export const reopenAttendanceSessionServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ACADEMICS_MANAGE)
    return attendanceService.reopenSession(context, data.tenantId, data.id)
  })

export const listAttendanceSessionsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({ filters: attendanceFiltersSchema.optional() }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ATTENDANCE_VIEW)
    return attendanceService.listSessions(
      context,
      data.tenantId,
      data.filters ?? {},
    )
  })

export const getStudentAttendanceServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      studentId: z.string().uuid(),
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ATTENDANCE_VIEW)
    return attendanceService.getStudentAttendanceHistory(
      context,
      data.tenantId,
      data.studentId,
      { from: data.from, to: data.to },
    )
  })

export const listStaffAttendanceServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({ filters: attendanceFiltersSchema.optional() }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ATTENDANCE_VIEW)
    return attendanceService.listStaffAttendance(
      context,
      data.tenantId,
      data.filters ?? {},
    )
  })

export const recordStaffAttendanceServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: staffAttendanceSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ATTENDANCE_MARK)
    return attendanceService.recordStaffAttendance(
      context,
      data.tenantId,
      data.input,
    )
  })

export const listAttendanceExceptionsServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(
    schoolBase.extend({ filters: attendanceFiltersSchema.optional() }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ATTENDANCE_VIEW)
    return attendanceService.listExceptions(
      context,
      data.tenantId,
      data.filters ?? {},
    )
  })

export const requestAttendanceExceptionServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(schoolBase.extend({ input: attendanceExceptionSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ATTENDANCE_VIEW)
    return attendanceService.requestException(
      context,
      data.tenantId,
      data.input,
    )
  })

export const decideAttendanceExceptionServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(schoolWithId.extend({ input: decisionSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ATTENDANCE_MARK)
    return attendanceService.decideException(
      context,
      data.tenantId,
      data.id,
      data.input.decision,
    )
  })

export const getAttendanceAnalyticsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({ filters: attendanceAnalyticsSchema.optional() }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ATTENDANCE_VIEW)
    return attendanceService.getAttendanceAnalytics(
      context,
      data.tenantId,
      data.filters ?? {},
    )
  })

// --- Timetable --------------------------------------------------------------

export const listTimetableServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({ filters: timetableFiltersSchema.optional() }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ACADEMICS_VIEW)
    return timetableService.listTimetable(
      context,
      data.tenantId,
      data.filters ?? {},
    )
  })

export const checkSlotConflictsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: conflictCheckSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ACADEMICS_VIEW)
    const { exceptId, ...candidate } = data.input
    return timetableService.checkSlotConflicts(
      context,
      data.tenantId,
      candidate,
      exceptId,
    )
  })

export const createTimetableSlotServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: timetableSlotSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ACADEMICS_MANAGE)
    return timetableService.createTimetableSlot(
      context,
      data.tenantId,
      data.input,
    )
  })

export const updateTimetableSlotServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolWithId.extend({
      input: z.object({
        subjectId: z.string().uuid().optional(),
        teacherStaffId: z.string().uuid().nullish(),
        roomId: z.string().uuid().nullish(),
        bellPeriodId: z.string().uuid().optional(),
        dayOfWeek: z.coerce.number().int().min(0).max(6).optional(),
        startTime: z.string().optional(),
        endTime: z.string().optional(),
        isActive: z.boolean().optional(),
        notes: z.string().trim().max(4000).nullish(),
      }),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ACADEMICS_MANAGE)
    return timetableService.updateTimetableSlot(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const deleteTimetableSlotServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ACADEMICS_MANAGE)
    return timetableService.deleteTimetableSlot(context, data.tenantId, data.id)
  })

export const auditTimetableServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      academicYearId: z.string().uuid().optional(),
      termId: z.string().uuid().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ACADEMICS_VIEW)
    return timetableService.auditTimetable(context, data.tenantId, {
      academicYearId: data.academicYearId,
      termId: data.termId,
    })
  })

export const listSubstitutionsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
      substituteStaffId: z.string().uuid().optional(),
      statusCode: z.string().trim().max(32).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ACADEMICS_VIEW)
    return timetableService.listSubstitutions(context, data.tenantId, {
      from: data.from,
      to: data.to,
      substituteStaffId: data.substituteStaffId,
      statusCode: data.statusCode,
    })
  })

export const assignSubstitutionServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: substitutionSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ACADEMICS_MANAGE)
    return timetableService.assignSubstitution(
      context,
      data.tenantId,
      data.input,
    )
  })

export const cancelSubstitutionServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ACADEMICS_MANAGE)
    return timetableService.cancelSubstitution(context, data.tenantId, data.id)
  })

// --- Assessments ------------------------------------------------------------

export const listAssessmentsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      academicYearId: z.string().uuid().optional(),
      termId: z.string().uuid().optional(),
      sectionId: z.string().uuid().optional(),
      subjectId: z.string().uuid().optional(),
      teacherStaffId: z.string().uuid().optional(),
      statusCode: z.string().trim().max(32).optional(),
      assessmentType: z.string().trim().max(32).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ACADEMICS_VIEW)
    return timetableService.listAssessments(context, data.tenantId, {
      academicYearId: data.academicYearId,
      termId: data.termId,
      sectionId: data.sectionId,
      subjectId: data.subjectId,
      teacherStaffId: data.teacherStaffId,
      statusCode: data.statusCode,
      assessmentType: data.assessmentType,
    })
  })

export const createAssessmentServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: assessmentSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, GRADES_ENTER)
    return timetableService.createAssessment(context, data.tenantId, data.input)
  })

export const updateAssessmentServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: assessmentSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, GRADES_ENTER)
    return timetableService.updateAssessment(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const deleteAssessmentServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, GRADES_ENTER)
    return timetableService.deleteAssessment(context, data.tenantId, data.id)
  })

export const getAssessmentScoreSheetServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, GRADES_ENTER)
    return examService.getAssessmentScoreSheet(context, data.tenantId, data.id)
  })

export const saveAssessmentGradesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: gradeEntryRowsSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, GRADES_ENTER)
    return examService.saveAssessmentGrades(
      context,
      data.tenantId,
      data.id,
      data.input.rows,
    )
  })

// --- Exams ------------------------------------------------------------------

export const listExamsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ filters: examFiltersSchema.optional() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, [
      EXAMS_MANAGE,
      GRADES_ENTER,
    ])
    return examService.listExams(context, data.tenantId, data.filters ?? {})
  })

export const getExamServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, [
      EXAMS_MANAGE,
      GRADES_ENTER,
    ])
    return examService.getExam(context, data.tenantId, data.id)
  })

export const createExamServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: examSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, EXAMS_MANAGE)
    return examService.createExam(context, data.tenantId, data.input)
  })

export const updateExamServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: examSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, EXAMS_MANAGE)
    return examService.updateExam(context, data.tenantId, data.id, data.input)
  })

export const deleteExamServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, EXAMS_MANAGE)
    return examService.deleteExam(context, data.tenantId, data.id)
  })

export const addExamSubjectServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: examSubjectSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, EXAMS_MANAGE)
    return examService.addExamSubject(context, data.tenantId, data.input)
  })

export const updateExamSubjectServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: examSubjectSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, EXAMS_MANAGE)
    return examService.updateExamSubject(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const deleteExamSubjectServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, EXAMS_MANAGE)
    return examService.deleteExamSubject(context, data.tenantId, data.id)
  })

// --- Grade entry + report cards ---------------------------------------------

export const getExamScoreSheetServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, GRADES_ENTER)
    return examService.getExamScoreSheet(context, data.tenantId, data.id)
  })

export const saveExamGradesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: gradeEntryRowsSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, GRADES_ENTER)
    return examService.saveExamGrades(
      context,
      data.tenantId,
      data.id,
      data.input.rows,
    )
  })

export const generateReportCardsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: generateReportCardsSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, GRADES_PUBLISH)
    return examService.generateReportCards(
      context,
      data.tenantId,
      data.input.examId,
      {
        sectionId: data.input.sectionId,
      },
    )
  })

export const listReportCardsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({ filters: reportCardFiltersSchema.optional() }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, [
      GRADES_ENTER,
      GRADES_PUBLISH,
    ])
    return examService.listReportCards(
      context,
      data.tenantId,
      data.filters ?? {},
    )
  })

export const getReportCardServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, [
      GRADES_ENTER,
      GRADES_PUBLISH,
    ])
    return examService.getReportCard(context, data.tenantId, data.id)
  })

export const saveReportCardRemarksServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: reportCardRemarksSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, GRADES_ENTER)
    return examService.saveReportCardRemarks(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const publishResultsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, GRADES_PUBLISH)
    return examService.publishResults(context, data.tenantId, data.id)
  })

// --- Promotion --------------------------------------------------------------

export const evaluatePromotionsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: evaluatePromotionsSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, GRADES_PUBLISH)
    return examService.evaluatePromotions(context, data.tenantId, data.input)
  })

export const listPromotionResultsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      academicYearId: z.string().uuid().optional(),
      decisionCode: z.string().trim().max(32).optional(),
      fromSectionId: z.string().uuid().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, GRADES_PUBLISH)
    return examService.listPromotionResults(context, data.tenantId, {
      academicYearId: data.academicYearId,
      decisionCode: data.decisionCode,
      fromSectionId: data.fromSectionId,
    })
  })

export const overridePromotionServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: promotionOverrideSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, GRADES_PUBLISH)
    return examService.overridePromotion(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

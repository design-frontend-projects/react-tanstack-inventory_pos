'use client'

import {
  SCHOOL_KEYS,
  useSchoolMutation,
  useSchoolQuery,
} from '#/features/school/use-school-query'
import {
  addExamSubjectServerFn,
  assignSubstitutionServerFn,
  auditTimetableServerFn,
  cancelSubstitutionServerFn,
  checkSlotConflictsServerFn,
  createAssessmentServerFn,
  createExamServerFn,
  createTimetableSlotServerFn,
  decideAttendanceExceptionServerFn,
  deleteAssessmentServerFn,
  deleteExamServerFn,
  deleteExamSubjectServerFn,
  deleteTimetableSlotServerFn,
  evaluatePromotionsServerFn,
  generateReportCardsServerFn,
  getAssessmentScoreSheetServerFn,
  getAttendanceAnalyticsServerFn,
  getExamScoreSheetServerFn,
  getExamServerFn,
  getReportCardServerFn,
  getStudentAttendanceServerFn,
  listAssessmentsServerFn,
  listAttendanceExceptionsServerFn,
  listAttendanceSessionsServerFn,
  listExamsServerFn,
  listPromotionResultsServerFn,
  listReportCardsServerFn,
  listStaffAttendanceServerFn,
  listSubstitutionsServerFn,
  listTimetableServerFn,
  lockAttendanceSessionServerFn,
  markAttendanceServerFn,
  openAttendanceSessionServerFn,
  overridePromotionServerFn,
  publishResultsServerFn,
  recordStaffAttendanceServerFn,
  reopenAttendanceSessionServerFn,
  requestAttendanceExceptionServerFn,
  saveAssessmentGradesServerFn,
  saveExamGradesServerFn,
  saveReportCardRemarksServerFn,
  updateAssessmentServerFn,
  updateExamServerFn,
  updateExamSubjectServerFn,
  updateTimetableSlotServerFn,
} from '#/features/school/academics-server-functions'

// Query + mutation hooks for attendance, timetable, assessments, exams, grade
// entry, report cards, and promotion.

// --- Attendance -------------------------------------------------------------

export function useAttendanceSessions(
  filters: {
    sectionId?: string
    classId?: string
    from?: Date
    to?: Date
    statusCode?: string
  } = {},
) {
  return useSchoolQuery(
    [SCHOOL_KEYS.attendance],
    listAttendanceSessionsServerFn,
    {
      filters,
    },
  )
}

export function useStudentAttendance(
  studentId: string | null,
  range: { from?: Date; to?: Date } = {},
) {
  return useSchoolQuery(
    [SCHOOL_KEYS.attendance, 'student'],
    getStudentAttendanceServerFn,
    studentId ? { studentId, ...range } : undefined,
    { enabled: Boolean(studentId) },
  )
}

export function useStaffAttendance(
  filters: {
    staffProfileId?: string
    from?: Date
    to?: Date
    statusCode?: string
  } = {},
) {
  return useSchoolQuery(
    [SCHOOL_KEYS.staffAttendance],
    listStaffAttendanceServerFn,
    { filters },
  )
}

export function useAttendanceExceptions(
  filters: {
    studentId?: string
    statusCode?: string
    from?: Date
    to?: Date
  } = {},
) {
  return useSchoolQuery(
    [SCHOOL_KEYS.exceptions],
    listAttendanceExceptionsServerFn,
    { filters },
  )
}

export function useAttendanceAnalytics(
  filters: { from?: Date; to?: Date; sectionId?: string } = {},
) {
  return useSchoolQuery(
    [SCHOOL_KEYS.attendance, 'analytics'],
    getAttendanceAnalyticsServerFn,
    { filters },
  )
}

const ATTENDANCE_KEYS = [
  SCHOOL_KEYS.attendance,
  SCHOOL_KEYS.staffAttendance,
  SCHOOL_KEYS.exceptions,
  SCHOOL_KEYS.dashboard,
] as const

export function useAttendanceMutations() {
  return {
    openSession: useSchoolMutation(openAttendanceSessionServerFn, [
      ...ATTENDANCE_KEYS,
    ]),
    markAttendance: useSchoolMutation(markAttendanceServerFn, [
      ...ATTENDANCE_KEYS,
    ]),
    lockSession: useSchoolMutation(lockAttendanceSessionServerFn, [
      ...ATTENDANCE_KEYS,
    ]),
    reopenSession: useSchoolMutation(reopenAttendanceSessionServerFn, [
      ...ATTENDANCE_KEYS,
    ]),
    recordStaffAttendance: useSchoolMutation(recordStaffAttendanceServerFn, [
      ...ATTENDANCE_KEYS,
    ]),
    requestException: useSchoolMutation(requestAttendanceExceptionServerFn, [
      ...ATTENDANCE_KEYS,
    ]),
    decideException: useSchoolMutation(decideAttendanceExceptionServerFn, [
      ...ATTENDANCE_KEYS,
    ]),
  }
}

// --- Timetable --------------------------------------------------------------

export function useTimetable(
  filters: {
    academicYearId?: string
    termId?: string
    sectionId?: string
    classId?: string
    teacherStaffId?: string
    roomId?: string
    dayOfWeek?: number
  } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.timetable], listTimetableServerFn, {
    filters,
  })
}

export function useTimetableAudit(
  filters: {
    academicYearId?: string
    termId?: string
  } = {},
) {
  return useSchoolQuery(
    [SCHOOL_KEYS.timetable, 'audit'],
    auditTimetableServerFn,
    filters,
  )
}

export function useSubstitutions(
  filters: {
    from?: Date
    to?: Date
    substituteStaffId?: string
    statusCode?: string
  } = {},
) {
  return useSchoolQuery(
    [SCHOOL_KEYS.substitutions],
    listSubstitutionsServerFn,
    filters,
  )
}

export function useTimetableMutations() {
  const keys = [
    SCHOOL_KEYS.timetable,
    SCHOOL_KEYS.substitutions,
    SCHOOL_KEYS.attendance,
  ] as const

  return {
    checkConflicts: useSchoolMutation(checkSlotConflictsServerFn, []),
    createSlot: useSchoolMutation(createTimetableSlotServerFn, [...keys]),
    updateSlot: useSchoolMutation(updateTimetableSlotServerFn, [...keys]),
    deleteSlot: useSchoolMutation(deleteTimetableSlotServerFn, [...keys]),
    assignSubstitution: useSchoolMutation(assignSubstitutionServerFn, [
      ...keys,
    ]),
    cancelSubstitution: useSchoolMutation(cancelSubstitutionServerFn, [
      ...keys,
    ]),
  }
}

// --- Assessments ------------------------------------------------------------

export function useAssessments(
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
  return useSchoolQuery(
    [SCHOOL_KEYS.assessments],
    listAssessmentsServerFn,
    filters,
  )
}

export function useAssessmentScoreSheet(id: string | null) {
  return useSchoolQuery(
    [SCHOOL_KEYS.assessments, 'scores'],
    getAssessmentScoreSheetServerFn,
    id ? { id } : undefined,
    { enabled: Boolean(id) },
  )
}

export function useAssessmentMutations() {
  const keys = [SCHOOL_KEYS.assessments, SCHOOL_KEYS.grades_entry] as const

  return {
    createAssessment: useSchoolMutation(createAssessmentServerFn, [...keys]),
    updateAssessment: useSchoolMutation(updateAssessmentServerFn, [...keys]),
    deleteAssessment: useSchoolMutation(deleteAssessmentServerFn, [...keys]),
    saveGrades: useSchoolMutation(saveAssessmentGradesServerFn, [...keys]),
  }
}

// --- Exams + results --------------------------------------------------------

export function useExams(
  filters: {
    academicYearId?: string
    termId?: string
    gradeLevelId?: string
    statusCode?: string
    examType?: string
  } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.exams], listExamsServerFn, { filters })
}

export function useExam(id: string | null) {
  return useSchoolQuery(
    [SCHOOL_KEYS.exams, 'detail'],
    getExamServerFn,
    id ? { id } : undefined,
    { enabled: Boolean(id) },
  )
}

export function useExamScoreSheet(examSubjectId: string | null) {
  return useSchoolQuery(
    [SCHOOL_KEYS.grades_entry],
    getExamScoreSheetServerFn,
    examSubjectId ? { id: examSubjectId } : undefined,
    { enabled: Boolean(examSubjectId) },
  )
}

export function useReportCards(
  filters: {
    examId?: string
    sectionId?: string
    studentId?: string
    academicYearId?: string
    statusCode?: string
  } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.reportCards], listReportCardsServerFn, {
    filters,
  })
}

export function useReportCard(id: string | null) {
  return useSchoolQuery(
    [SCHOOL_KEYS.reportCards, 'detail'],
    getReportCardServerFn,
    id ? { id } : undefined,
    { enabled: Boolean(id) },
  )
}

export function usePromotionResults(
  filters: {
    academicYearId?: string
    decisionCode?: string
    fromSectionId?: string
  } = {},
) {
  return useSchoolQuery(
    [SCHOOL_KEYS.promotions],
    listPromotionResultsServerFn,
    filters,
  )
}

const EXAM_KEYS = [
  SCHOOL_KEYS.exams,
  SCHOOL_KEYS.grades_entry,
  SCHOOL_KEYS.reportCards,
  SCHOOL_KEYS.promotions,
  SCHOOL_KEYS.dashboard,
] as const

export function useExamMutations() {
  return {
    createExam: useSchoolMutation(createExamServerFn, [...EXAM_KEYS]),
    updateExam: useSchoolMutation(updateExamServerFn, [...EXAM_KEYS]),
    deleteExam: useSchoolMutation(deleteExamServerFn, [...EXAM_KEYS]),
    addExamSubject: useSchoolMutation(addExamSubjectServerFn, [...EXAM_KEYS]),
    updateExamSubject: useSchoolMutation(updateExamSubjectServerFn, [
      ...EXAM_KEYS,
    ]),
    deleteExamSubject: useSchoolMutation(deleteExamSubjectServerFn, [
      ...EXAM_KEYS,
    ]),
    saveGrades: useSchoolMutation(saveExamGradesServerFn, [...EXAM_KEYS]),
    generateReportCards: useSchoolMutation(generateReportCardsServerFn, [
      ...EXAM_KEYS,
    ]),
    saveRemarks: useSchoolMutation(saveReportCardRemarksServerFn, [
      ...EXAM_KEYS,
    ]),
    publishResults: useSchoolMutation(publishResultsServerFn, [...EXAM_KEYS]),
    evaluatePromotions: useSchoolMutation(evaluatePromotionsServerFn, [
      ...EXAM_KEYS,
    ]),
    overridePromotion: useSchoolMutation(overridePromotionServerFn, [
      ...EXAM_KEYS,
    ]),
  }
}

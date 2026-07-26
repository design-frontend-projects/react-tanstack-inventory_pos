'use client'

import {
  SCHOOL_KEYS,
  useSchoolMutation,
  useSchoolQuery,
} from '#/features/school/use-school-query'
import {
  addApplicationDocumentServerFn,
  addStudentDocumentServerFn,
  approveTransferServerFn,
  assignTeacherServerFn,
  changeStudentStatusServerFn,
  createApplicationServerFn,
  createContractServerFn,
  createGuardianServerFn,
  createInquiryServerFn,
  createInquirySourceServerFn,
  createStaffServerFn,
  createStudentServerFn,
  deactivateStaffServerFn,
  decideApplicationServerFn,
  decideLeaveServerFn,
  deleteInquiryServerFn,
  deleteStudentDocumentServerFn,
  deleteStudentServerFn,
  enrollApplicantServerFn,
  getAdmissionsPipelineServerFn,
  getApplicationServerFn,
  getGuardianStudentsServerFn,
  getStaffServerFn,
  getStudentServerFn,
  getStudentTimelineServerFn,
  getTeachingLoadServerFn,
  linkGuardianServerFn,
  listApplicationsServerFn,
  listAssignmentsServerFn,
  listContractsServerFn,
  listEnrollmentsServerFn,
  listGuardiansServerFn,
  listInquiriesServerFn,
  listInquirySourcesServerFn,
  listLeaveRequestsServerFn,
  listPayrollLinksServerFn,
  listPendingDocumentsServerFn,
  listScheduledAssessmentsServerFn,
  listStaffServerFn,
  listStudentDocumentsServerFn,
  listStudentsServerFn,
  listTransfersServerFn,
  moveApplicationStageServerFn,
  recordInterviewOutcomeServerFn,
  recordTestResultServerFn,
  rejectTransferServerFn,
  removeAssignmentServerFn,
  requestLeaveServerFn,
  requestTransferServerFn,
  saveHealthProfileServerFn,
  scheduleAdmissionTestServerFn,
  scheduleInterviewServerFn,
  submitApplicationServerFn,
  syncPayrollPeriodServerFn,
  unlinkGuardianServerFn,
  updateApplicationServerFn,
  updateAssignmentServerFn,
  updateContractServerFn,
  updateGuardianServerFn,
  updateInquiryServerFn,
  updateStaffServerFn,
  updateStudentServerFn,
  verifyApplicationDocumentServerFn,
  verifyStudentDocumentServerFn,
} from '#/features/school/people-server-functions'

// Query + mutation hooks for admissions, students/guardians, and school staff.

// --- Admissions -------------------------------------------------------------

export function useAdmissionsPipeline(academicYearId?: string) {
  return useSchoolQuery(
    [SCHOOL_KEYS.pipeline],
    getAdmissionsPipelineServerFn,
    academicYearId ? { academicYearId } : undefined,
  )
}

export function useInquirySources() {
  return useSchoolQuery(
    [SCHOOL_KEYS.inquirySources],
    listInquirySourcesServerFn,
  )
}

export function useInquiries(
  filters: Record<string, unknown> = {},
  page: { skip?: number; take?: number } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.inquiries], listInquiriesServerFn, {
    filters,
    ...page,
  })
}

export function useApplications(
  filters: Record<string, unknown> = {},
  page: { skip?: number; take?: number } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.applications], listApplicationsServerFn, {
    filters,
    ...page,
  })
}

export function useApplication(id: string | null) {
  return useSchoolQuery(
    [SCHOOL_KEYS.applications, 'detail'],
    getApplicationServerFn,
    id ? { id } : undefined,
    { enabled: Boolean(id) },
  )
}

export function usePendingDocuments(
  page: { skip?: number; take?: number } = {},
) {
  return useSchoolQuery(
    [SCHOOL_KEYS.documents],
    listPendingDocumentsServerFn,
    page,
  )
}

export function useScheduledAssessments(
  filters: { from?: Date; to?: Date; statusCode?: string } = {},
) {
  return useSchoolQuery(
    [SCHOOL_KEYS.scheduling],
    listScheduledAssessmentsServerFn,
    filters,
  )
}

export function useEnrollments(
  filters: {
    academicYearId?: string
    sectionId?: string
    classId?: string
    statusCode?: string
  } = {},
) {
  return useSchoolQuery(
    [SCHOOL_KEYS.enrollments],
    listEnrollmentsServerFn,
    filters,
  )
}

const ADMISSIONS_KEYS = [
  SCHOOL_KEYS.inquiries,
  SCHOOL_KEYS.applications,
  SCHOOL_KEYS.pipeline,
  SCHOOL_KEYS.documents,
  SCHOOL_KEYS.scheduling,
] as const

export function useAdmissionsMutations() {
  return {
    createInquirySource: useSchoolMutation(createInquirySourceServerFn, [
      SCHOOL_KEYS.inquirySources,
    ]),
    createInquiry: useSchoolMutation(createInquiryServerFn, [
      ...ADMISSIONS_KEYS,
    ]),
    updateInquiry: useSchoolMutation(updateInquiryServerFn, [
      ...ADMISSIONS_KEYS,
    ]),
    deleteInquiry: useSchoolMutation(deleteInquiryServerFn, [
      ...ADMISSIONS_KEYS,
    ]),

    createApplication: useSchoolMutation(createApplicationServerFn, [
      ...ADMISSIONS_KEYS,
    ]),
    updateApplication: useSchoolMutation(updateApplicationServerFn, [
      ...ADMISSIONS_KEYS,
    ]),
    submitApplication: useSchoolMutation(submitApplicationServerFn, [
      ...ADMISSIONS_KEYS,
    ]),
    moveStage: useSchoolMutation(moveApplicationStageServerFn, [
      ...ADMISSIONS_KEYS,
    ]),
    decideApplication: useSchoolMutation(decideApplicationServerFn, [
      ...ADMISSIONS_KEYS,
    ]),

    addDocument: useSchoolMutation(addApplicationDocumentServerFn, [
      ...ADMISSIONS_KEYS,
    ]),
    verifyDocument: useSchoolMutation(verifyApplicationDocumentServerFn, [
      ...ADMISSIONS_KEYS,
    ]),

    scheduleInterview: useSchoolMutation(scheduleInterviewServerFn, [
      ...ADMISSIONS_KEYS,
    ]),
    recordInterviewOutcome: useSchoolMutation(recordInterviewOutcomeServerFn, [
      ...ADMISSIONS_KEYS,
    ]),
    scheduleTest: useSchoolMutation(scheduleAdmissionTestServerFn, [
      ...ADMISSIONS_KEYS,
    ]),
    recordTestResult: useSchoolMutation(recordTestResultServerFn, [
      ...ADMISSIONS_KEYS,
    ]),

    enrollApplicant: useSchoolMutation(enrollApplicantServerFn, [
      ...ADMISSIONS_KEYS,
      SCHOOL_KEYS.students,
      SCHOOL_KEYS.enrollments,
      SCHOOL_KEYS.sections,
      SCHOOL_KEYS.dashboard,
    ]),
  }
}

// --- Students + guardians ---------------------------------------------------

export function useStudents(
  filters: Record<string, unknown> = {},
  page: { skip?: number; take?: number } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.students], listStudentsServerFn, {
    filters,
    ...page,
  })
}

export function useStudent(id: string | null) {
  return useSchoolQuery(
    [SCHOOL_KEYS.students, 'detail'],
    getStudentServerFn,
    id ? { id } : undefined,
    { enabled: Boolean(id) },
  )
}

export function useStudentTimeline(id: string | null) {
  return useSchoolQuery(
    [SCHOOL_KEYS.students, 'timeline'],
    getStudentTimelineServerFn,
    id ? { id } : undefined,
    { enabled: Boolean(id) },
  )
}

export function useGuardians(
  search?: string,
  page: { skip?: number; take?: number } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.guardians], listGuardiansServerFn, {
    search,
    ...page,
  })
}

export function useGuardianStudents(id: string | null) {
  return useSchoolQuery(
    [SCHOOL_KEYS.guardians, 'students'],
    getGuardianStudentsServerFn,
    id ? { id } : undefined,
    { enabled: Boolean(id) },
  )
}

export function useStudentDocuments(
  filters: {
    studentId?: string
    documentType?: string
    isVerified?: boolean
  } = {},
  page: { skip?: number; take?: number } = {},
) {
  return useSchoolQuery(
    [SCHOOL_KEYS.documents, 'student'],
    listStudentDocumentsServerFn,
    {
      ...filters,
      ...page,
    },
  )
}

export function useTransfers(
  filters: {
    studentId?: string
    statusCode?: string
    transferType?: string
  } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.transfers], listTransfersServerFn, filters)
}

const STUDENT_KEYS = [
  SCHOOL_KEYS.students,
  SCHOOL_KEYS.guardians,
  SCHOOL_KEYS.transfers,
  SCHOOL_KEYS.documents,
  SCHOOL_KEYS.dashboard,
] as const

export function useStudentMutations() {
  return {
    createStudent: useSchoolMutation(createStudentServerFn, [...STUDENT_KEYS]),
    updateStudent: useSchoolMutation(updateStudentServerFn, [...STUDENT_KEYS]),
    changeStatus: useSchoolMutation(changeStudentStatusServerFn, [
      ...STUDENT_KEYS,
      SCHOOL_KEYS.enrollments,
      SCHOOL_KEYS.sections,
    ]),
    deleteStudent: useSchoolMutation(deleteStudentServerFn, [...STUDENT_KEYS]),

    createGuardian: useSchoolMutation(createGuardianServerFn, [
      ...STUDENT_KEYS,
    ]),
    updateGuardian: useSchoolMutation(updateGuardianServerFn, [
      ...STUDENT_KEYS,
    ]),
    linkGuardian: useSchoolMutation(linkGuardianServerFn, [...STUDENT_KEYS]),
    unlinkGuardian: useSchoolMutation(unlinkGuardianServerFn, [
      ...STUDENT_KEYS,
    ]),

    addDocument: useSchoolMutation(addStudentDocumentServerFn, [
      ...STUDENT_KEYS,
    ]),
    verifyDocument: useSchoolMutation(verifyStudentDocumentServerFn, [
      ...STUDENT_KEYS,
    ]),
    deleteDocument: useSchoolMutation(deleteStudentDocumentServerFn, [
      ...STUDENT_KEYS,
    ]),

    saveHealthProfile: useSchoolMutation(saveHealthProfileServerFn, [
      ...STUDENT_KEYS,
      SCHOOL_KEYS.health,
    ]),

    requestTransfer: useSchoolMutation(requestTransferServerFn, [
      ...STUDENT_KEYS,
    ]),
    approveTransfer: useSchoolMutation(approveTransferServerFn, [
      ...STUDENT_KEYS,
      SCHOOL_KEYS.enrollments,
      SCHOOL_KEYS.sections,
    ]),
    rejectTransfer: useSchoolMutation(rejectTransferServerFn, [
      ...STUDENT_KEYS,
    ]),
  }
}

// --- Staff ------------------------------------------------------------------

export function useSchoolStaff(
  filters: Record<string, unknown> = {},
  page: { skip?: number; take?: number } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.staff], listStaffServerFn, {
    filters,
    ...page,
  })
}

export function useStaffMember(id: string | null) {
  return useSchoolQuery(
    [SCHOOL_KEYS.staff, 'detail'],
    getStaffServerFn,
    id ? { id } : undefined,
    { enabled: Boolean(id) },
  )
}

export function useTeacherAssignments(
  filters: {
    staffProfileId?: string
    academicYearId?: string
    sectionId?: string
    subjectId?: string
    statusCode?: string
  } = {},
) {
  return useSchoolQuery(
    [SCHOOL_KEYS.assignments],
    listAssignmentsServerFn,
    filters,
  )
}

export function useTeachingLoad(academicYearId?: string) {
  return useSchoolQuery(
    [SCHOOL_KEYS.assignments, 'load'],
    getTeachingLoadServerFn,
    academicYearId ? { academicYearId } : undefined,
  )
}

export function useStaffContracts(
  filters: { staffProfileId?: string; statusCode?: string } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.contracts], listContractsServerFn, filters)
}

export function useStaffLeave(
  filters: { staffProfileId?: string; statusCode?: string } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.leave], listLeaveRequestsServerFn, filters)
}

export function usePayrollLinks(
  filters: { periodCode?: string; staffProfileId?: string } = {},
) {
  return useSchoolQuery(
    [SCHOOL_KEYS.payroll],
    listPayrollLinksServerFn,
    filters,
  )
}

const STAFF_KEYS = [
  SCHOOL_KEYS.staff,
  SCHOOL_KEYS.assignments,
  SCHOOL_KEYS.contracts,
  SCHOOL_KEYS.leave,
  SCHOOL_KEYS.payroll,
  SCHOOL_KEYS.dashboard,
] as const

export function useStaffMutations() {
  return {
    createStaff: useSchoolMutation(createStaffServerFn, [...STAFF_KEYS]),
    updateStaff: useSchoolMutation(updateStaffServerFn, [...STAFF_KEYS]),
    deactivateStaff: useSchoolMutation(deactivateStaffServerFn, [
      ...STAFF_KEYS,
    ]),

    assignTeacher: useSchoolMutation(assignTeacherServerFn, [
      ...STAFF_KEYS,
      SCHOOL_KEYS.timetable,
    ]),
    updateAssignment: useSchoolMutation(updateAssignmentServerFn, [
      ...STAFF_KEYS,
    ]),
    removeAssignment: useSchoolMutation(removeAssignmentServerFn, [
      ...STAFF_KEYS,
    ]),

    createContract: useSchoolMutation(createContractServerFn, [...STAFF_KEYS]),
    updateContract: useSchoolMutation(updateContractServerFn, [...STAFF_KEYS]),

    requestLeave: useSchoolMutation(requestLeaveServerFn, [...STAFF_KEYS]),
    decideLeave: useSchoolMutation(decideLeaveServerFn, [
      ...STAFF_KEYS,
      SCHOOL_KEYS.staffAttendance,
      SCHOOL_KEYS.substitutions,
    ]),

    syncPayroll: useSchoolMutation(syncPayrollPeriodServerFn, [
      SCHOOL_KEYS.payroll,
    ]),
  }
}

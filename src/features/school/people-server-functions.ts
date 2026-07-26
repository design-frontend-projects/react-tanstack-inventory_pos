import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import * as admissionsService from '#/server/school/admissions-service'
import * as staffService from '#/server/school/staff-service'
import * as studentService from '#/server/school/student-service'
import {
  resolveSchoolContext,
  schoolBase,
  schoolWithId,
} from '#/features/school/server-context'
import {
  admissionTestSchema,
  applicationDecisionSchema,
  applicationDocumentSchema,
  applicationFiltersSchema,
  applicationSchema,
  decisionSchema,
  documentVerificationSchema,
  enrollApplicantSchema,
  guardianSchema,
  healthProfileSchema,
  interviewOutcomeSchema,
  interviewSchema,
  inquiryFiltersSchema,
  inquirySchema,
  inquirySourceSchema,
  payrollSyncSchema,
  staffContractSchema,
  staffFiltersSchema,
  staffLeaveSchema,
  staffProfileSchema,
  studentDocumentSchema,
  studentFiltersSchema,
  studentGuardianLinkSchema,
  studentSchema,
  studentStatusSchema,
  studentTransferSchema,
  teacherAssignmentSchema,
  testResultSchema,
} from '#/features/school/people-validation'
import { paginationSchema } from '#/features/school/validation'

// Server functions for admissions, the student master, guardians, and staff.
// Permission codes mirror the RBAC catalog; teacher-scope narrowing happens
// inside the services.

const ADMISSIONS_VIEW = 'school.admissions.view'
const ADMISSIONS_CREATE = 'school.admissions.create'
const ADMISSIONS_APPROVE = 'school.admissions.approve'
const STUDENTS_VIEW = 'school.students.view'
const STUDENTS_MANAGE = 'school.students.manage'
const HR_VIEW = 'school.hr.view'
const HR_MANAGE = 'school.hr.manage'
const HEALTH_MANAGE = 'school.health.manage'

const page = paginationSchema.shape

// --- Admissions: inquiries --------------------------------------------------

export const listInquirySourcesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ADMISSIONS_VIEW)
    return admissionsService.listInquirySources(context, data.tenantId)
  })

export const createInquirySourceServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: inquirySourceSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ADMISSIONS_CREATE)
    return admissionsService.createInquirySource(
      context,
      data.tenantId,
      data.input,
    )
  })

export const listInquiriesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({ filters: inquiryFiltersSchema.optional(), ...page }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ADMISSIONS_VIEW)
    return admissionsService.listInquiries(
      context,
      data.tenantId,
      data.filters ?? {},
      { skip: data.skip, take: data.take },
    )
  })

export const createInquiryServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: inquirySchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ADMISSIONS_CREATE)
    return admissionsService.createInquiry(context, data.tenantId, data.input)
  })

export const updateInquiryServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: inquirySchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ADMISSIONS_CREATE)
    return admissionsService.updateInquiry(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const deleteInquiryServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ADMISSIONS_CREATE)
    return admissionsService.deleteInquiry(context, data.tenantId, data.id)
  })

// --- Admissions: applications ------------------------------------------------

export const listApplicationsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      filters: applicationFiltersSchema.optional(),
      ...page,
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ADMISSIONS_VIEW)
    return admissionsService.listApplications(
      context,
      data.tenantId,
      data.filters ?? {},
      { skip: data.skip, take: data.take },
    )
  })

export const getApplicationServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ADMISSIONS_VIEW)
    return admissionsService.getApplication(context, data.tenantId, data.id)
  })

export const createApplicationServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: applicationSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ADMISSIONS_CREATE)
    return admissionsService.createApplication(
      context,
      data.tenantId,
      data.input,
    )
  })

export const updateApplicationServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: applicationSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ADMISSIONS_CREATE)
    return admissionsService.updateApplication(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const submitApplicationServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ADMISSIONS_CREATE)
    return admissionsService.submitApplication(context, data.tenantId, data.id)
  })

export const moveApplicationStageServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolWithId.extend({ stageCode: z.string().trim().min(1).max(32) }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ADMISSIONS_CREATE)
    return admissionsService.moveApplicationStage(
      context,
      data.tenantId,
      data.id,
      data.stageCode,
    )
  })

export const decideApplicationServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: applicationDecisionSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ADMISSIONS_APPROVE)
    return admissionsService.decideApplication(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const addApplicationDocumentServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: applicationDocumentSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ADMISSIONS_CREATE)
    return admissionsService.addApplicationDocument(
      context,
      data.tenantId,
      data.input,
    )
  })

export const listPendingDocumentsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ ...page }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ADMISSIONS_VIEW)
    return admissionsService.listPendingDocuments(context, data.tenantId, {
      skip: data.skip,
      take: data.take,
    })
  })

export const verifyApplicationDocumentServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(schoolWithId.extend({ input: documentVerificationSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ADMISSIONS_CREATE)
    return admissionsService.verifyApplicationDocument(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

// --- Admissions: scheduling + enrollment -------------------------------------

export const listScheduledAssessmentsServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(
    schoolBase.extend({
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
      statusCode: z.string().trim().max(32).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ADMISSIONS_VIEW)
    return admissionsService.listScheduledAssessments(context, data.tenantId, {
      from: data.from,
      to: data.to,
      statusCode: data.statusCode,
    })
  })

export const scheduleInterviewServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: interviewSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ADMISSIONS_CREATE)
    return admissionsService.scheduleInterview(
      context,
      data.tenantId,
      data.input,
    )
  })

export const recordInterviewOutcomeServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: interviewOutcomeSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ADMISSIONS_CREATE)
    return admissionsService.recordInterviewOutcome(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const scheduleAdmissionTestServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: admissionTestSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ADMISSIONS_CREATE)
    return admissionsService.scheduleAdmissionTest(
      context,
      data.tenantId,
      data.input,
    )
  })

export const recordTestResultServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: testResultSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ADMISSIONS_CREATE)
    return admissionsService.recordTestResult(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const enrollApplicantServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: enrollApplicantSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ADMISSIONS_APPROVE)
    return admissionsService.enrollApplicant(context, data.tenantId, data.input)
  })

export const listEnrollmentsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      academicYearId: z.string().uuid().optional(),
      sectionId: z.string().uuid().optional(),
      classId: z.string().uuid().optional(),
      statusCode: z.string().trim().max(32).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ADMISSIONS_VIEW)
    return admissionsService.listEnrollments(context, data.tenantId, {
      academicYearId: data.academicYearId,
      sectionId: data.sectionId,
      classId: data.classId,
      statusCode: data.statusCode,
    })
  })

export const getAdmissionsPipelineServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({ academicYearId: z.string().uuid().optional() }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, ADMISSIONS_VIEW)
    return admissionsService.getAdmissionsPipeline(context, data.tenantId, {
      academicYearId: data.academicYearId,
    })
  })

// --- Students ---------------------------------------------------------------

export const listStudentsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({ filters: studentFiltersSchema.optional(), ...page }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, STUDENTS_VIEW)
    return studentService.listStudents(
      context,
      data.tenantId,
      data.filters ?? {},
      { skip: data.skip, take: data.take },
    )
  })

export const getStudentServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, STUDENTS_VIEW)
    return studentService.getStudent(context, data.tenantId, data.id)
  })

export const createStudentServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: studentSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, STUDENTS_MANAGE)
    return studentService.createStudent(context, data.tenantId, data.input)
  })

export const updateStudentServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: studentSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, STUDENTS_MANAGE)
    return studentService.updateStudent(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const changeStudentStatusServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: studentStatusSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, STUDENTS_MANAGE)
    return studentService.changeStudentStatus(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const deleteStudentServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, STUDENTS_MANAGE)
    return studentService.deleteStudent(context, data.tenantId, data.id)
  })

export const getStudentTimelineServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, STUDENTS_VIEW)
    return studentService.getStudentTimeline(context, data.tenantId, data.id)
  })

// --- Guardians --------------------------------------------------------------

export const listGuardiansServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      search: z.string().trim().max(120).optional(),
      ...page,
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, STUDENTS_VIEW)
    return studentService.listGuardians(
      context,
      data.tenantId,
      { search: data.search },
      { skip: data.skip, take: data.take },
    )
  })

export const createGuardianServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: guardianSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, STUDENTS_MANAGE)
    return studentService.createGuardian(context, data.tenantId, data.input)
  })

export const updateGuardianServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: guardianSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, STUDENTS_MANAGE)
    return studentService.updateGuardian(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const linkGuardianServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: studentGuardianLinkSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, STUDENTS_MANAGE)
    return studentService.linkGuardian(context, data.tenantId, data.input)
  })

export const unlinkGuardianServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, STUDENTS_MANAGE)
    return studentService.unlinkGuardian(context, data.tenantId, data.id)
  })

export const getGuardianStudentsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, STUDENTS_VIEW)
    return studentService.getGuardianStudents(context, data.tenantId, data.id)
  })

// --- Student documents + health + transfers ---------------------------------

export const listStudentDocumentsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      studentId: z.string().uuid().optional(),
      documentType: z.string().trim().max(64).optional(),
      isVerified: z.boolean().optional(),
      ...page,
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, STUDENTS_VIEW)
    return studentService.listStudentDocuments(
      context,
      data.tenantId,
      {
        studentId: data.studentId,
        documentType: data.documentType,
        isVerified: data.isVerified,
      },
      { skip: data.skip, take: data.take },
    )
  })

export const addStudentDocumentServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: studentDocumentSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, STUDENTS_MANAGE)
    return studentService.addStudentDocument(context, data.tenantId, data.input)
  })

export const verifyStudentDocumentServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ isVerified: z.boolean() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, STUDENTS_MANAGE)
    return studentService.verifyStudentDocument(
      context,
      data.tenantId,
      data.id,
      {
        isVerified: data.isVerified,
      },
    )
  })

export const deleteStudentDocumentServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, STUDENTS_MANAGE)
    return studentService.deleteStudentDocument(context, data.tenantId, data.id)
  })

export const saveHealthProfileServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      studentId: z.string().uuid(),
      input: healthProfileSchema,
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, [
      HEALTH_MANAGE,
      STUDENTS_MANAGE,
    ])
    return studentService.saveHealthProfile(
      context,
      data.tenantId,
      data.studentId,
      data.input,
    )
  })

export const listTransfersServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      studentId: z.string().uuid().optional(),
      statusCode: z.string().trim().max(32).optional(),
      transferType: z.string().trim().max(32).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, STUDENTS_VIEW)
    return studentService.listTransfers(context, data.tenantId, {
      studentId: data.studentId,
      statusCode: data.statusCode,
      transferType: data.transferType,
    })
  })

export const requestTransferServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: studentTransferSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, STUDENTS_MANAGE)
    return studentService.requestTransfer(context, data.tenantId, data.input)
  })

export const approveTransferServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, STUDENTS_MANAGE)
    return studentService.approveTransfer(context, data.tenantId, data.id)
  })

export const rejectTransferServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolWithId.extend({ reason: z.string().trim().min(3).max(1000) }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, STUDENTS_MANAGE)
    return studentService.rejectTransfer(
      context,
      data.tenantId,
      data.id,
      data.reason,
    )
  })

// --- Staff ------------------------------------------------------------------

export const listStaffServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({ filters: staffFiltersSchema.optional(), ...page }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, HR_VIEW)
    return staffService.listStaff(context, data.tenantId, data.filters ?? {}, {
      skip: data.skip,
      take: data.take,
    })
  })

export const getStaffServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, HR_VIEW)
    return staffService.getStaff(context, data.tenantId, data.id)
  })

export const createStaffServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: staffProfileSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, HR_MANAGE)
    return staffService.createStaff(context, data.tenantId, data.input)
  })

export const updateStaffServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: staffProfileSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, HR_MANAGE)
    return staffService.updateStaff(context, data.tenantId, data.id, data.input)
  })

export const deactivateStaffServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, HR_MANAGE)
    return staffService.deactivateStaff(context, data.tenantId, data.id)
  })

export const listAssignmentsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      staffProfileId: z.string().uuid().optional(),
      academicYearId: z.string().uuid().optional(),
      sectionId: z.string().uuid().optional(),
      subjectId: z.string().uuid().optional(),
      statusCode: z.string().trim().max(32).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, HR_VIEW)
    return staffService.listAssignments(context, data.tenantId, {
      staffProfileId: data.staffProfileId,
      academicYearId: data.academicYearId,
      sectionId: data.sectionId,
      subjectId: data.subjectId,
      statusCode: data.statusCode,
    })
  })

export const assignTeacherServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: teacherAssignmentSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, HR_MANAGE)
    return staffService.assignTeacher(context, data.tenantId, data.input)
  })

export const updateAssignmentServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolWithId.extend({ input: teacherAssignmentSchema.partial() }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, HR_MANAGE)
    return staffService.updateAssignment(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const removeAssignmentServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, HR_MANAGE)
    return staffService.removeAssignment(context, data.tenantId, data.id)
  })

export const getTeachingLoadServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({ academicYearId: z.string().uuid().optional() }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, HR_VIEW)
    return staffService.getTeachingLoad(context, data.tenantId, {
      academicYearId: data.academicYearId,
    })
  })

export const listContractsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      staffProfileId: z.string().uuid().optional(),
      statusCode: z.string().trim().max(32).optional(),
      expiringBefore: z.coerce.date().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, HR_VIEW)
    return staffService.listContracts(context, data.tenantId, {
      staffProfileId: data.staffProfileId,
      statusCode: data.statusCode,
      expiringBefore: data.expiringBefore,
    })
  })

export const createContractServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: staffContractSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, HR_MANAGE)
    return staffService.createContract(context, data.tenantId, data.input)
  })

export const updateContractServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: staffContractSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, HR_MANAGE)
    return staffService.updateContract(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const listLeaveRequestsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      staffProfileId: z.string().uuid().optional(),
      statusCode: z.string().trim().max(32).optional(),
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, HR_VIEW)
    return staffService.listLeaveRequests(context, data.tenantId, {
      staffProfileId: data.staffProfileId,
      statusCode: data.statusCode,
      from: data.from,
      to: data.to,
    })
  })

export const requestLeaveServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: staffLeaveSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, HR_VIEW)
    return staffService.requestLeave(context, data.tenantId, data.input)
  })

export const decideLeaveServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: decisionSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, HR_MANAGE)
    return staffService.decideLeave(context, data.tenantId, data.id, data.input)
  })

export const listPayrollLinksServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      periodCode: z.string().trim().max(32).optional(),
      staffProfileId: z.string().uuid().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, HR_VIEW)
    return staffService.listPayrollLinks(context, data.tenantId, {
      periodCode: data.periodCode,
      staffProfileId: data.staffProfileId,
    })
  })

export const syncPayrollPeriodServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: payrollSyncSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, HR_MANAGE)
    return staffService.syncPayrollPeriod(context, data.tenantId, data.input)
  })

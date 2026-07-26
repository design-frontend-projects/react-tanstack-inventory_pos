import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import * as provisioning from '#/server/school/provisioning-service'
import * as setupService from '#/server/school/setup-service'
import {
  resolveSchoolContext,
  schoolBase,
  schoolWithId,
} from '#/features/school/server-context'
import {
  academicYearSchema,
  bellPeriodSchema,
  calendarEventSchema,
  campusSchema,
  classSchema,
  gradeLevelSchema,
  gradingBandSchema,
  gradingScaleSchema,
  optionalModulesSchema,
  promotionRuleSchema,
  provisionSchoolSchema,
  roomSchema,
  schoolProfileSchema,
  sectionSchema,
  subjectSchema,
  termSchema,
} from '#/features/school/validation'

const VIEW = 'school.setup.view'
const MANAGE = 'school.setup.manage'
const SETTINGS = 'school.settings.manage'

const listFilters = schoolBase.extend({
  academicYearId: z.string().uuid().optional(),
  campusId: z.string().uuid().optional(),
  gradeLevelId: z.string().uuid().optional(),
  classId: z.string().uuid().optional(),
  includeInactive: z.boolean().optional(),
})

// --- Reference data + profile -----------------------------------------------

export const getSetupReferenceDataServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({ academicYearId: z.string().uuid().optional() }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, VIEW)
    return setupService.getSetupReferenceData(context, data.tenantId, {
      academicYearId: data.academicYearId,
    })
  })

export const getSchoolProfileServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, VIEW)
    return setupService.getSchoolProfile(context, data.tenantId)
  })

export const saveSchoolProfileServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: schoolProfileSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, SETTINGS)
    return setupService.saveSchoolProfile(context, data.tenantId, data.input)
  })

// --- Campuses ---------------------------------------------------------------

export const listCampusesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(listFilters)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, VIEW)
    return setupService.listCampuses(context, data.tenantId, {
      includeInactive: data.includeInactive,
    })
  })

export const createCampusServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: campusSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.createCampus(context, data.tenantId, data.input)
  })

export const updateCampusServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: campusSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.updateCampus(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const deleteCampusServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.deleteCampus(context, data.tenantId, data.id)
  })

// --- Academic years ---------------------------------------------------------

export const listAcademicYearsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, VIEW)
    return setupService.listAcademicYears(context, data.tenantId)
  })

export const createAcademicYearServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: academicYearSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.createAcademicYear(context, data.tenantId, data.input)
  })

export const updateAcademicYearServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolWithId.extend({
      input: z.object({
        campusId: z.string().uuid().nullish(),
        code: z.string().trim().min(1).max(32).optional(),
        name: z.string().trim().min(1).max(160).optional(),
        startDate: z.coerce.date().optional(),
        endDate: z.coerce.date().optional(),
        statusCode: z.enum(['planning', 'active', 'closed']).optional(),
        isCurrent: z.boolean().optional(),
        resultsLocked: z.boolean().optional(),
      }),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.updateAcademicYear(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

// --- Terms ------------------------------------------------------------------

export const listTermsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(listFilters)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, VIEW)
    return setupService.listTerms(context, data.tenantId, {
      academicYearId: data.academicYearId,
    })
  })

export const createTermServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: termSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.createTerm(context, data.tenantId, data.input)
  })

export const updateTermServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolWithId.extend({
      input: z.object({
        code: z.string().trim().min(1).max(32).optional(),
        name: z.string().trim().min(1).max(160).optional(),
        sequence: z.coerce.number().int().min(1).max(12).optional(),
        startDate: z.coerce.date().optional(),
        endDate: z.coerce.date().optional(),
        statusCode: z.enum(['planning', 'active', 'closed']).optional(),
        isCurrent: z.boolean().optional(),
      }),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.updateTerm(context, data.tenantId, data.id, data.input)
  })

// --- Grade levels -----------------------------------------------------------

export const listGradeLevelsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(listFilters)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, VIEW)
    return setupService.listGradeLevels(context, data.tenantId, {
      includeInactive: data.includeInactive,
    })
  })

export const createGradeLevelServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: gradeLevelSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.createGradeLevel(context, data.tenantId, data.input)
  })

export const updateGradeLevelServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: gradeLevelSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.updateGradeLevel(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const deleteGradeLevelServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.deleteGradeLevel(context, data.tenantId, data.id)
  })

// --- Classes ----------------------------------------------------------------

export const listClassesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(listFilters)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, VIEW)
    return setupService.listClasses(context, data.tenantId, {
      academicYearId: data.academicYearId,
      campusId: data.campusId,
      gradeLevelId: data.gradeLevelId,
      includeInactive: data.includeInactive,
    })
  })

export const createClassServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: classSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.createClass(context, data.tenantId, data.input)
  })

export const updateClassServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: classSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.updateClass(context, data.tenantId, data.id, data.input)
  })

export const deleteClassServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.deleteClass(context, data.tenantId, data.id)
  })

// --- Sections ---------------------------------------------------------------

export const listSectionsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(listFilters)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, VIEW)
    return setupService.listSections(context, data.tenantId, {
      classId: data.classId,
      includeInactive: data.includeInactive,
    })
  })

export const createSectionServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: sectionSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.createSection(context, data.tenantId, data.input)
  })

export const updateSectionServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: sectionSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.updateSection(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const deleteSectionServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.deleteSection(context, data.tenantId, data.id)
  })

// --- Subjects + rooms -------------------------------------------------------

export const listSubjectsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(listFilters)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, VIEW)
    return setupService.listSubjects(context, data.tenantId, {
      gradeLevelId: data.gradeLevelId,
      includeInactive: data.includeInactive,
    })
  })

export const createSubjectServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: subjectSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.createSubject(context, data.tenantId, data.input)
  })

export const updateSubjectServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: subjectSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.updateSubject(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const deleteSubjectServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.deleteSubject(context, data.tenantId, data.id)
  })

export const listRoomsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(listFilters)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, VIEW)
    return setupService.listRooms(context, data.tenantId, {
      campusId: data.campusId,
      includeInactive: data.includeInactive,
    })
  })

export const createRoomServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: roomSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.createRoom(context, data.tenantId, data.input)
  })

export const updateRoomServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: roomSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.updateRoom(context, data.tenantId, data.id, data.input)
  })

export const deleteRoomServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.deleteRoom(context, data.tenantId, data.id)
  })

// --- Bell periods + calendar ------------------------------------------------

export const listBellPeriodsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(listFilters)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, VIEW)
    return setupService.listBellPeriods(context, data.tenantId, {
      campusId: data.campusId,
      includeInactive: data.includeInactive,
    })
  })

export const createBellPeriodServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: bellPeriodSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.createBellPeriod(context, data.tenantId, data.input)
  })

export const updateBellPeriodServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolWithId.extend({
      input: z.object({
        name: z.string().trim().min(1).max(160).optional(),
        sequence: z.coerce.number().int().min(1).max(30).optional(),
        startTime: z.string().optional(),
        endTime: z.string().optional(),
        periodType: z
          .enum(['lesson', 'break', 'assembly', 'activity'])
          .optional(),
        isInstructional: z.boolean().optional(),
        isActive: z.boolean().optional(),
      }),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.updateBellPeriod(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const deleteBellPeriodServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.deleteBellPeriod(context, data.tenantId, data.id)
  })

export const listCalendarEventsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    listFilters.extend({
      eventType: z.string().trim().max(32).optional(),
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, VIEW)
    return setupService.listCalendarEvents(context, data.tenantId, {
      academicYearId: data.academicYearId,
      campusId: data.campusId,
      eventType: data.eventType,
      from: data.from,
      to: data.to,
    })
  })

export const createCalendarEventServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: calendarEventSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.createCalendarEvent(context, data.tenantId, data.input)
  })

export const updateCalendarEventServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolWithId.extend({
      input: z.object({
        title: z.string().trim().min(1).max(160).optional(),
        description: z.string().trim().max(4000).nullish(),
        eventType: z
          .enum(['holiday', 'exam', 'event', 'meeting', 'activity', 'break'])
          .optional(),
        startDate: z.coerce.date().optional(),
        endDate: z.coerce.date().optional(),
        isAllDay: z.boolean().optional(),
        isHoliday: z.boolean().optional(),
        audienceCode: z
          .enum(['all', 'students', 'staff', 'guardians'])
          .optional(),
        colorHex: z.string().nullish(),
      }),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.updateCalendarEvent(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const deleteCalendarEventServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.deleteCalendarEvent(context, data.tenantId, data.id)
  })

// --- Grading + promotion ----------------------------------------------------

export const listGradingScalesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, VIEW)
    return setupService.listGradingScales(context, data.tenantId)
  })

export const createGradingScaleServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: gradingScaleSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.createGradingScale(context, data.tenantId, data.input)
  })

export const updateGradingScaleServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: gradingScaleSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.updateGradingScale(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const saveGradingBandServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: gradingBandSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.saveGradingBand(context, data.tenantId, data.input)
  })

export const deleteGradingBandServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.deleteGradingBand(context, data.tenantId, data.id)
  })

export const listPromotionRulesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, VIEW)
    return setupService.listPromotionRules(context, data.tenantId)
  })

export const createPromotionRuleServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: promotionRuleSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.createPromotionRule(context, data.tenantId, data.input)
  })

export const updatePromotionRuleServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: promotionRuleSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.updatePromotionRule(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const deletePromotionRuleServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, MANAGE)
    return setupService.deletePromotionRule(context, data.tenantId, data.id)
  })

// --- Onboarding + module activation -----------------------------------------

export const getProvisioningStatusServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase)
  .handler(async ({ data }) => {
    await resolveSchoolContext(data, VIEW)
    return provisioning.getProvisioningStatus(data.tenantId)
  })

export const provisionSchoolServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: provisionSchoolSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, SETTINGS)
    return provisioning.provisionSchoolTenant(
      data.tenantId,
      context.profileId,
      data.input,
    )
  })

export const setOptionalModulesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: optionalModulesSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, SETTINGS)
    return provisioning.setOptionalModules(
      data.tenantId,
      context.profileId,
      data.input.codes,
    )
  })

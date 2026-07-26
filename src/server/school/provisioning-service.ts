import { prisma } from '#/server/db/client'
import * as commsRepo from '#/server/repos/school-communication-repo'
import * as configRepo from '#/server/repos/school-config-repo'
import * as admissionsRepo from '#/server/repos/school-admissions-repo'
import * as feeRepo from '#/server/repos/school-fee-repo'
import * as setupRepo from '#/server/repos/school-setup-repo'
import { createAuditLog } from '#/server/repos/audit-log-repo'
import {
  DEFAULT_BELL_PERIODS,
  DEFAULT_FEE_CATEGORIES,
  DEFAULT_GRADE_LEVELS,
  DEFAULT_GRADING_BANDS,
  DEFAULT_INQUIRY_SOURCES,
  DEFAULT_MESSAGE_TEMPLATES,
  DEFAULT_NOTIFICATION_RULES,
  RECOMMENDED_MODULE_CODES,
  SCHOOL_OPTIONAL_MODULE_CODES,
} from '#/features/school/school-defaults'
import type { PrismaClientLike } from '#/server/db/types'

// New-school-tenant provisioning. Called from owner onboarding when the tenant's
// business activity is `school`, and re-runnable from the setup wizard.
//
// Every step is idempotent: it checks for an existing row before creating one, so
// re-running never duplicates the academic structure. That matters because the
// onboarding wizard lets an owner revisit any step.

export interface ProvisionSchoolInput {
  schoolName: string
  schoolType?: string
  curriculum?: string | null
  currencyCode?: string
  timezone?: string
  campusName?: string | null
  campusCount?: number
  academicYearStart?: Date
  academicYearEnd?: Date
  termCount?: number
  gradeLevelCodes?: Array<string>
  enableFees?: boolean
  enableNotifications?: boolean
  optionalModules?: Array<string>
}

export interface ProvisionSchoolResult {
  profileId: string
  campusIds: Array<string>
  academicYearId: string
  termIds: Array<string>
  gradeLevelIds: Array<string>
  classIds: Array<string>
  sectionIds: Array<string>
  subjectIds: Array<string>
  gradingScaleId: string
  promotionRuleId: string
  feeCategoryIds: Array<string>
  enabledModuleCodes: Array<string>
  created: boolean
}

function defaultYearWindow(): { start: Date; end: Date; label: string } {
  const now = new Date()
  // Academic years are labelled by the calendar year they start in; a tenant
  // onboarding after June is presumed to be preparing the *next* year.
  const startYear =
    now.getUTCMonth() >= 5 ? now.getUTCFullYear() : now.getUTCFullYear() - 1

  return {
    start: new Date(Date.UTC(startYear, 7, 1)),
    end: new Date(Date.UTC(startYear + 1, 5, 30)),
    label: `${startYear}-${startYear + 1}`,
  }
}

function splitIntoTerms(
  start: Date,
  end: Date,
  count: number,
): Array<{ start: Date; end: Date }> {
  const total = end.getTime() - start.getTime()
  const slice = Math.floor(total / Math.max(1, count))

  return Array.from({ length: Math.max(1, count) }, (_unused, index) => ({
    start: new Date(start.getTime() + slice * index),
    end:
      index === count - 1
        ? end
        : new Date(start.getTime() + slice * (index + 1) - 24 * 60 * 60 * 1000),
  }))
}

// Enables the recommended module set (plus any chosen optional extensions) in
// `tenant_modules`. Unknown codes are ignored so a marketplace rename cannot
// break onboarding.
async function enableModules(
  tenantId: string,
  codes: ReadonlyArray<string>,
  client: PrismaClientLike,
): Promise<Array<string>> {
  const modules = await client.module.findMany({
    where: { tenantId: null, deletedAt: null, code: { in: [...codes] } },
    select: { id: true, code: true },
  })

  for (const module of modules) {
    await client.tenantModule.upsert({
      where: { tenantId_moduleId: { tenantId, moduleId: module.id } },
      update: { isEnabled: true },
      create: { tenantId, moduleId: module.id, isEnabled: true },
    })
  }

  return modules.map((module) => module.code)
}

export async function provisionSchoolTenant(
  tenantId: string,
  actorProfileId: string | null,
  input: ProvisionSchoolInput,
): Promise<ProvisionSchoolResult> {
  const window =
    input.academicYearStart && input.academicYearEnd
      ? {
          start: input.academicYearStart,
          end: input.academicYearEnd,
          label: `${input.academicYearStart.getUTCFullYear()}-${input.academicYearEnd.getUTCFullYear()}`,
        }
      : defaultYearWindow()

  const gradeCodes =
    input.gradeLevelCodes && input.gradeLevelCodes.length > 0
      ? DEFAULT_GRADE_LEVELS.filter((grade) =>
          input.gradeLevelCodes?.includes(grade.code),
        )
      : DEFAULT_GRADE_LEVELS

  const result = await prisma.$transaction(
    async (tx) => {
      // --- Profile ----------------------------------------------------------
      const profile = await setupRepo.upsertProfile(
        tenantId,
        {
          schoolName: input.schoolName,
          schoolType: input.schoolType ?? 'k12',
          curriculum: input.curriculum ?? null,
          currencyCode: input.currencyCode ?? 'USD',
        },
        actorProfileId,
        tx,
      )

      // --- Campuses ---------------------------------------------------------
      const existingCampuses = await setupRepo.listCampuses(
        tenantId,
        { includeInactive: true },
        tx,
      )
      const campusIds = existingCampuses.map((campus) => campus.id)
      const targetCampusCount = Math.max(1, input.campusCount ?? 1)

      for (
        let index = campusIds.length;
        index < targetCampusCount;
        index += 1
      ) {
        const campus = await setupRepo.createCampus(
          tenantId,
          {
            code: index === 0 ? 'MAIN' : `CAMPUS-${index + 1}`,
            name:
              index === 0
                ? (input.campusName ?? `${input.schoolName} — Main Campus`)
                : `${input.schoolName} — Campus ${index + 1}`,
            campusType: index === 0 ? 'main' : 'branch',
            timezone: input.timezone ?? 'UTC',
            isPrimary: index === 0,
          },
          actorProfileId,
          tx,
        )
        campusIds.push(campus.id)
      }
      const primaryCampusId = campusIds[0]

      // --- Academic year + terms -------------------------------------------
      const existingYear = await setupRepo.findCurrentAcademicYear(tenantId, tx)
      const year =
        existingYear ??
        (await setupRepo.createAcademicYear(
          tenantId,
          {
            code: window.label,
            name: `Academic Year ${window.label}`,
            startDate: window.start,
            endDate: window.end,
            statusCode: 'active',
            isCurrent: true,
          },
          actorProfileId,
          tx,
        ))

      const existingTerms = await setupRepo.listTerms(
        tenantId,
        { academicYearId: year.id },
        tx,
      )
      const termIds = existingTerms.map((term) => term.id)

      if (termIds.length === 0) {
        const slices = splitIntoTerms(
          year.startDate,
          year.endDate,
          input.termCount ?? 3,
        )
        for (const [index, slice] of slices.entries()) {
          const term = await setupRepo.createTerm(
            tenantId,
            {
              academicYearId: year.id,
              code: `T${index + 1}`,
              name: `Term ${index + 1}`,
              sequence: index + 1,
              startDate: slice.start,
              endDate: slice.end,
              statusCode: index === 0 ? 'active' : 'planning',
              isCurrent: index === 0,
            },
            actorProfileId,
            tx,
          )
          termIds.push(term.id)
        }
      }

      // --- Grade levels, classes, sections ---------------------------------
      const existingGrades = await setupRepo.listGradeLevels(
        tenantId,
        { includeInactive: true },
        tx,
      )
      const gradeByCode = new Map(
        existingGrades.map((grade) => [grade.code, grade]),
      )
      const gradeLevelIds: Array<string> = []
      const classIds: Array<string> = []
      const sectionIds: Array<string> = []

      for (const definition of gradeCodes) {
        const grade =
          gradeByCode.get(definition.code) ??
          (await setupRepo.createGradeLevel(
            tenantId,
            {
              code: definition.code,
              name: definition.name,
              nameAr: definition.nameAr,
              stageCode: definition.stageCode,
              sequence: definition.sequence,
              minAge: definition.minAge,
              maxAge: definition.maxAge,
            },
            actorProfileId,
            tx,
          ))
        gradeLevelIds.push(grade.id)

        // One class + one section per grade gets the school operational on day
        // one; more can be added from School Setup.
        const existingClasses = await setupRepo.listClasses(
          tenantId,
          {
            academicYearId: year.id,
            gradeLevelId: grade.id,
            includeInactive: true,
          },
          tx,
        )
        const klass =
          existingClasses[0] ??
          (await setupRepo.createClass(
            tenantId,
            {
              campusId: primaryCampusId,
              gradeLevelId: grade.id,
              academicYearId: year.id,
              code: `${definition.code}-A`,
              name: `${definition.name} A`,
              capacity: 30,
            },
            actorProfileId,
            tx,
          ))
        classIds.push(klass.id)

        const existingSections = await setupRepo.listSections(
          tenantId,
          { classId: klass.id, includeInactive: true },
          tx,
        )
        const section =
          existingSections[0] ??
          (await setupRepo.createSection(
            tenantId,
            { classId: klass.id, code: 'A', name: 'Section A', capacity: 30 },
            actorProfileId,
            tx,
          ))
        sectionIds.push(section.id)
      }

      // --- Subjects ---------------------------------------------------------
      const existingSubjects = await setupRepo.listSubjects(
        tenantId,
        { includeInactive: true },
        tx,
      )
      const subjectCodes = new Set(
        existingSubjects.map((subject) => subject.code),
      )
      const subjectIds = existingSubjects.map((subject) => subject.id)

      for (const definition of CORE_SUBJECTS) {
        if (subjectCodes.has(definition.code)) continue
        const subject = await setupRepo.createSubject(
          tenantId,
          {
            code: definition.code,
            name: definition.name,
            nameAr: definition.nameAr,
            subjectType: definition.subjectType,
            isElective: definition.isElective,
            maxMark: 100,
            passMark: 50,
          },
          actorProfileId,
          tx,
        )
        subjectIds.push(subject.id)
      }

      // --- Bell periods -----------------------------------------------------
      const existingPeriods = await configRepo.listBellPeriods(
        tenantId,
        { includeInactive: true },
        tx,
      )
      const periodCodes = new Set(existingPeriods.map((period) => period.code))
      for (const definition of DEFAULT_BELL_PERIODS) {
        if (periodCodes.has(definition.code)) continue
        await configRepo.createBellPeriod(
          tenantId,
          {
            code: definition.code,
            name: definition.name,
            sequence: definition.sequence,
            startTime: definition.startTime,
            endTime: definition.endTime,
            periodType: definition.periodType,
            isInstructional: definition.isInstructional,
          },
          actorProfileId,
          tx,
        )
      }

      // --- Grading scale + bands -------------------------------------------
      const existingScale = await configRepo.findDefaultGradingScale(
        tenantId,
        tx,
      )
      const scale =
        existingScale ??
        (await configRepo.createGradingScale(
          tenantId,
          {
            code: 'DEFAULT',
            name: 'Default Grading Scale',
            scaleType: 'percentage',
            passMark: 50,
            maxGpa: 4,
            isDefault: true,
          },
          actorProfileId,
          tx,
        ))

      for (const band of DEFAULT_GRADING_BANDS) {
        await configRepo.upsertGradingBand(
          tenantId,
          { scaleId: scale.id, ...band },
          actorProfileId,
          tx,
        )
      }

      // --- Promotion rule ---------------------------------------------------
      const existingRules = await configRepo.listPromotionRules(tenantId, tx)
      const promotionRule =
        existingRules[0] ??
        (await configRepo.createPromotionRule(
          tenantId,
          {
            code: 'DEFAULT',
            name: 'Default Promotion Rule',
            minAveragePercent: 50,
            minAttendancePercent: 75,
            maxFailedSubjects: 2,
            allowConditional: true,
          },
          actorProfileId,
          tx,
        ))

      // --- Fee categories (optional) ---------------------------------------
      const feeCategoryIds: Array<string> = []
      if (input.enableFees !== false) {
        const existingCategories = await feeRepo.listFeeCategories(
          tenantId,
          { includeInactive: true },
          tx,
        )
        const categoryCodes = new Set(
          existingCategories.map((category) => category.code),
        )
        feeCategoryIds.push(
          ...existingCategories.map((category) => category.id),
        )

        for (const definition of DEFAULT_FEE_CATEGORIES) {
          if (categoryCodes.has(definition.code)) continue
          const category = await feeRepo.createFeeCategory(
            tenantId,
            definition,
            actorProfileId,
            tx,
          )
          feeCategoryIds.push(category.id)
        }
      }

      // --- Inquiry sources --------------------------------------------------
      const existingSources = await admissionsRepo.listInquirySources(
        tenantId,
        tx,
      )
      const sourceCodes = new Set(existingSources.map((source) => source.code))
      for (const definition of DEFAULT_INQUIRY_SOURCES) {
        if (sourceCodes.has(definition.code)) continue
        await admissionsRepo.createInquirySource(
          tenantId,
          definition,
          actorProfileId,
          tx,
        )
      }

      // --- Templates + notification rules (optional) ------------------------
      if (input.enableNotifications !== false) {
        const existingTemplates = await commsRepo.listMessageTemplates(
          tenantId,
          {},
          tx,
        )
        const templateKeys = new Set(
          existingTemplates.map(
            (template) => `${template.code}:${template.languageCode}`,
          ),
        )
        const templateIdByCode = new Map(
          existingTemplates.map((template) => [template.code, template.id]),
        )

        for (const definition of DEFAULT_MESSAGE_TEMPLATES) {
          const key = `${definition.code}:${definition.languageCode}`
          if (templateKeys.has(key)) continue
          const template = await commsRepo.createMessageTemplate(
            tenantId,
            {
              ...definition,
              variables: [...definition.variables],
              isSystem: true,
            },
            actorProfileId,
            tx,
          )
          templateIdByCode.set(definition.code, template.id)
        }

        const existingNotificationRules = await commsRepo.listNotificationRules(
          tenantId,
          {},
          tx,
        )
        const ruleCodes = new Set(
          existingNotificationRules.map((rule) => rule.code),
        )
        for (const definition of DEFAULT_NOTIFICATION_RULES) {
          if (ruleCodes.has(definition.code)) continue
          await commsRepo.createNotificationRule(
            tenantId,
            {
              code: definition.code,
              name: definition.name,
              triggerCode: definition.triggerCode,
              channelCodes: [...definition.channelCodes],
              audienceCode: definition.audienceCode,
              templateId: templateIdByCode.get(definition.templateCode) ?? null,
              delayMinutes: definition.delayMinutes,
            },
            actorProfileId,
            tx,
          )
        }
      }

      // --- Module activation ------------------------------------------------
      const optional = (input.optionalModules ?? []).filter((code) =>
        SCHOOL_OPTIONAL_MODULE_CODES.includes(code),
      )
      const enabledModuleCodes = await enableModules(
        tenantId,
        [...RECOMMENDED_MODULE_CODES, ...optional],
        tx,
      )

      return {
        profileId: profile.id,
        campusIds,
        academicYearId: year.id,
        termIds,
        gradeLevelIds,
        classIds,
        sectionIds,
        subjectIds,
        gradingScaleId: scale.id,
        promotionRuleId: promotionRule.id,
        feeCategoryIds,
        enabledModuleCodes,
        created: existingYear === null,
      }
    },
    // Provisioning touches ~15 tables; the default 5s interactive timeout is not
    // enough on a cold connection pool.
    { timeout: 120_000 },
  )

  await createAuditLog({
    tenantId,
    actorProfileId,
    actionKey: 'school.settings.manage',
    entityType: 'school_tenant_profile',
    entityId: result.profileId,
    newValues: {
      provisioned: true,
      schoolName: input.schoolName,
      campuses: result.campusIds.length,
      gradeLevels: result.gradeLevelIds.length,
      modules: result.enabledModuleCodes,
    },
  })

  return result
}

// Core subject set every school starts with; electives are added per grade later.
const CORE_SUBJECTS = [
  {
    code: 'MATH',
    name: 'Mathematics',
    nameAr: 'الرياضيات',
    subjectType: 'core',
    isElective: false,
  },
  {
    code: 'ENG',
    name: 'English',
    nameAr: 'اللغة الإنجليزية',
    subjectType: 'core',
    isElective: false,
  },
  {
    code: 'SCI',
    name: 'Science',
    nameAr: 'العلوم',
    subjectType: 'core',
    isElective: false,
  },
  {
    code: 'SOC',
    name: 'Social Studies',
    nameAr: 'الدراسات الاجتماعية',
    subjectType: 'core',
    isElective: false,
  },
  {
    code: 'ARA',
    name: 'Arabic',
    nameAr: 'اللغة العربية',
    subjectType: 'core',
    isElective: false,
  },
  {
    code: 'ICT',
    name: 'Computer Science',
    nameAr: 'علوم الحاسوب',
    subjectType: 'core',
    isElective: false,
  },
  {
    code: 'PE',
    name: 'Physical Education',
    nameAr: 'التربية البدنية',
    subjectType: 'activity',
    isElective: false,
  },
  {
    code: 'ART',
    name: 'Art',
    nameAr: 'الفنون',
    subjectType: 'activity',
    isElective: true,
  },
  {
    code: 'MUS',
    name: 'Music',
    nameAr: 'الموسيقى',
    subjectType: 'activity',
    isElective: true,
  },
] as const

// Read-only status for the onboarding wizard: which steps are already satisfied.
export async function getProvisioningStatus(tenantId: string) {
  const [
    profile,
    campuses,
    year,
    terms,
    grades,
    classes,
    subjects,
    scale,
    categories,
    modules,
  ] = await Promise.all([
    setupRepo.findProfile(tenantId),
    setupRepo.listCampuses(tenantId, { includeInactive: true }),
    setupRepo.findCurrentAcademicYear(tenantId),
    setupRepo.listTerms(tenantId),
    setupRepo.listGradeLevels(tenantId, { includeInactive: true }),
    setupRepo.listClasses(tenantId, { includeInactive: true }),
    setupRepo.listSubjects(tenantId, { includeInactive: true }),
    configRepo.findDefaultGradingScale(tenantId),
    feeRepo.listFeeCategories(tenantId, { includeInactive: true }),
    prisma.tenantModule.findMany({
      where: { tenantId, isEnabled: true },
      select: { module: { select: { code: true, name: true } } },
    }),
  ])

  return {
    steps: {
      profile: profile !== null,
      campus: campuses.length > 0,
      academicYear: year !== null,
      terms: terms.length > 0,
      gradeLevels: grades.length > 0,
      classes: classes.length > 0,
      subjects: subjects.length > 0,
      grading: scale !== null,
      fees: categories.length > 0,
    },
    counts: {
      campuses: campuses.length,
      terms: terms.length,
      gradeLevels: grades.length,
      classes: classes.length,
      subjects: subjects.length,
      feeCategories: categories.length,
    },
    schoolName: profile?.schoolName ?? null,
    academicYearCode: year?.code ?? null,
    enabledModules: modules.map((row) => row.module.code),
  }
}

// Module activation from School Settings. Optional extensions only — the core
// module set is managed by the platform owner via the marketplace.
export async function setOptionalModules(
  tenantId: string,
  actorProfileId: string | null,
  codes: Array<string>,
) {
  const allowed = codes.filter((code) =>
    SCHOOL_OPTIONAL_MODULE_CODES.includes(code),
  )
  const modules = await prisma.module.findMany({
    where: {
      tenantId: null,
      deletedAt: null,
      code: { in: [...SCHOOL_OPTIONAL_MODULE_CODES] },
    },
    select: { id: true, code: true },
  })

  for (const module of modules) {
    await prisma.tenantModule.upsert({
      where: { tenantId_moduleId: { tenantId, moduleId: module.id } },
      update: { isEnabled: allowed.includes(module.code) },
      create: {
        tenantId,
        moduleId: module.id,
        isEnabled: allowed.includes(module.code),
      },
    })
  }

  await createAuditLog({
    tenantId,
    actorProfileId,
    actionKey: 'school.settings.manage',
    entityType: 'tenant_modules',
    entityId: tenantId,
    newValues: { optionalModules: allowed },
  })

  return { enabled: allowed }
}

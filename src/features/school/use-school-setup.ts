'use client'

import {
  SCHOOL_KEYS,
  useSchoolMutation,
  useSchoolQuery,
} from '#/features/school/use-school-query'
import {
  createAcademicYearServerFn,
  createBellPeriodServerFn,
  createCalendarEventServerFn,
  createCampusServerFn,
  createClassServerFn,
  createGradeLevelServerFn,
  createGradingScaleServerFn,
  createPromotionRuleServerFn,
  createRoomServerFn,
  createSectionServerFn,
  createSubjectServerFn,
  createTermServerFn,
  deleteBellPeriodServerFn,
  deleteCalendarEventServerFn,
  deleteCampusServerFn,
  deleteClassServerFn,
  deleteGradeLevelServerFn,
  deleteGradingBandServerFn,
  deletePromotionRuleServerFn,
  deleteRoomServerFn,
  deleteSectionServerFn,
  deleteSubjectServerFn,
  getProvisioningStatusServerFn,
  getSchoolProfileServerFn,
  getSetupReferenceDataServerFn,
  listAcademicYearsServerFn,
  listBellPeriodsServerFn,
  listCalendarEventsServerFn,
  listCampusesServerFn,
  listClassesServerFn,
  listGradeLevelsServerFn,
  listGradingScalesServerFn,
  listPromotionRulesServerFn,
  listRoomsServerFn,
  listSectionsServerFn,
  listSubjectsServerFn,
  listTermsServerFn,
  provisionSchoolServerFn,
  saveGradingBandServerFn,
  saveSchoolProfileServerFn,
  setOptionalModulesServerFn,
  updateAcademicYearServerFn,
  updateBellPeriodServerFn,
  updateCalendarEventServerFn,
  updateCampusServerFn,
  updateClassServerFn,
  updateGradeLevelServerFn,
  updateGradingScaleServerFn,
  updatePromotionRuleServerFn,
  updateRoomServerFn,
  updateSectionServerFn,
  updateSubjectServerFn,
  updateTermServerFn,
} from '#/features/school/setup-server-functions'

// Query + mutation hooks for School Setup and the onboarding wizard.
// Reference data is cached for a minute: every setup screen and most dialogs
// read the same dropdown payload.

const REFERENCE_STALE_MS = 60_000

export function useSchoolReferenceData(academicYearId?: string) {
  return useSchoolQuery(
    [SCHOOL_KEYS.reference],
    getSetupReferenceDataServerFn,
    academicYearId ? { academicYearId } : undefined,
    { staleTimeMs: REFERENCE_STALE_MS },
  )
}

export function useSchoolProfile() {
  return useSchoolQuery([SCHOOL_KEYS.profile], getSchoolProfileServerFn)
}

export function useProvisioningStatus() {
  return useSchoolQuery([SCHOOL_KEYS.onboarding], getProvisioningStatusServerFn)
}

export function useCampuses(includeInactive = false) {
  return useSchoolQuery([SCHOOL_KEYS.campuses], listCampusesServerFn, {
    includeInactive,
  })
}

export function useAcademicYears() {
  return useSchoolQuery([SCHOOL_KEYS.years], listAcademicYearsServerFn)
}

export function useTerms(academicYearId?: string) {
  return useSchoolQuery([SCHOOL_KEYS.terms], listTermsServerFn, {
    academicYearId,
  })
}

export function useGradeLevels(includeInactive = false) {
  return useSchoolQuery([SCHOOL_KEYS.grades], listGradeLevelsServerFn, {
    includeInactive,
  })
}

export function useClasses(
  filters: {
    academicYearId?: string
    campusId?: string
    gradeLevelId?: string
    includeInactive?: boolean
  } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.classes], listClassesServerFn, filters)
}

export function useSections(
  filters: {
    classId?: string
    includeInactive?: boolean
  } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.sections], listSectionsServerFn, filters)
}

export function useSubjects(
  filters: {
    gradeLevelId?: string
    includeInactive?: boolean
  } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.subjects], listSubjectsServerFn, filters)
}

export function useRooms(
  filters: {
    campusId?: string
    includeInactive?: boolean
  } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.rooms], listRoomsServerFn, filters)
}

export function useBellPeriods(
  filters: {
    campusId?: string
    includeInactive?: boolean
  } = {},
) {
  return useSchoolQuery(
    [SCHOOL_KEYS.bellPeriods],
    listBellPeriodsServerFn,
    filters,
  )
}

export function useCalendarEvents(
  filters: {
    academicYearId?: string
    campusId?: string
    eventType?: string
    from?: Date
    to?: Date
  } = {},
) {
  return useSchoolQuery(
    [SCHOOL_KEYS.calendar],
    listCalendarEventsServerFn,
    filters,
  )
}

export function useGradingScales() {
  return useSchoolQuery([SCHOOL_KEYS.grading], listGradingScalesServerFn)
}

export function usePromotionRules() {
  return useSchoolQuery(
    [SCHOOL_KEYS.promotionRules],
    listPromotionRulesServerFn,
  )
}

// --- Mutations --------------------------------------------------------------

const STRUCTURE_KEYS = [SCHOOL_KEYS.reference, SCHOOL_KEYS.onboarding] as const

export function useSchoolSetupMutations() {
  return {
    saveProfile: useSchoolMutation(saveSchoolProfileServerFn, [
      SCHOOL_KEYS.profile,
      ...STRUCTURE_KEYS,
    ]),
    provisionSchool: useSchoolMutation(provisionSchoolServerFn, [
      SCHOOL_KEYS.profile,
      SCHOOL_KEYS.campuses,
      SCHOOL_KEYS.years,
      SCHOOL_KEYS.terms,
      SCHOOL_KEYS.grades,
      SCHOOL_KEYS.classes,
      SCHOOL_KEYS.sections,
      SCHOOL_KEYS.subjects,
      SCHOOL_KEYS.grading,
      ...STRUCTURE_KEYS,
    ]),
    setOptionalModules: useSchoolMutation(setOptionalModulesServerFn, [
      SCHOOL_KEYS.onboarding,
    ]),

    createCampus: useSchoolMutation(createCampusServerFn, [
      SCHOOL_KEYS.campuses,
      ...STRUCTURE_KEYS,
    ]),
    updateCampus: useSchoolMutation(updateCampusServerFn, [
      SCHOOL_KEYS.campuses,
      ...STRUCTURE_KEYS,
    ]),
    deleteCampus: useSchoolMutation(deleteCampusServerFn, [
      SCHOOL_KEYS.campuses,
      ...STRUCTURE_KEYS,
    ]),

    createAcademicYear: useSchoolMutation(createAcademicYearServerFn, [
      SCHOOL_KEYS.years,
      ...STRUCTURE_KEYS,
    ]),
    updateAcademicYear: useSchoolMutation(updateAcademicYearServerFn, [
      SCHOOL_KEYS.years,
      ...STRUCTURE_KEYS,
    ]),

    createTerm: useSchoolMutation(createTermServerFn, [
      SCHOOL_KEYS.terms,
      ...STRUCTURE_KEYS,
    ]),
    updateTerm: useSchoolMutation(updateTermServerFn, [
      SCHOOL_KEYS.terms,
      ...STRUCTURE_KEYS,
    ]),

    createGradeLevel: useSchoolMutation(createGradeLevelServerFn, [
      SCHOOL_KEYS.grades,
      ...STRUCTURE_KEYS,
    ]),
    updateGradeLevel: useSchoolMutation(updateGradeLevelServerFn, [
      SCHOOL_KEYS.grades,
      ...STRUCTURE_KEYS,
    ]),
    deleteGradeLevel: useSchoolMutation(deleteGradeLevelServerFn, [
      SCHOOL_KEYS.grades,
      ...STRUCTURE_KEYS,
    ]),

    createClass: useSchoolMutation(createClassServerFn, [
      SCHOOL_KEYS.classes,
      ...STRUCTURE_KEYS,
    ]),
    updateClass: useSchoolMutation(updateClassServerFn, [
      SCHOOL_KEYS.classes,
      ...STRUCTURE_KEYS,
    ]),
    deleteClass: useSchoolMutation(deleteClassServerFn, [
      SCHOOL_KEYS.classes,
      ...STRUCTURE_KEYS,
    ]),

    createSection: useSchoolMutation(createSectionServerFn, [
      SCHOOL_KEYS.sections,
      ...STRUCTURE_KEYS,
    ]),
    updateSection: useSchoolMutation(updateSectionServerFn, [
      SCHOOL_KEYS.sections,
      ...STRUCTURE_KEYS,
    ]),
    deleteSection: useSchoolMutation(deleteSectionServerFn, [
      SCHOOL_KEYS.sections,
      ...STRUCTURE_KEYS,
    ]),

    createSubject: useSchoolMutation(createSubjectServerFn, [
      SCHOOL_KEYS.subjects,
      ...STRUCTURE_KEYS,
    ]),
    updateSubject: useSchoolMutation(updateSubjectServerFn, [
      SCHOOL_KEYS.subjects,
      ...STRUCTURE_KEYS,
    ]),
    deleteSubject: useSchoolMutation(deleteSubjectServerFn, [
      SCHOOL_KEYS.subjects,
      ...STRUCTURE_KEYS,
    ]),

    createRoom: useSchoolMutation(createRoomServerFn, [
      SCHOOL_KEYS.rooms,
      ...STRUCTURE_KEYS,
    ]),
    updateRoom: useSchoolMutation(updateRoomServerFn, [
      SCHOOL_KEYS.rooms,
      ...STRUCTURE_KEYS,
    ]),
    deleteRoom: useSchoolMutation(deleteRoomServerFn, [
      SCHOOL_KEYS.rooms,
      ...STRUCTURE_KEYS,
    ]),

    createBellPeriod: useSchoolMutation(createBellPeriodServerFn, [
      SCHOOL_KEYS.bellPeriods,
      ...STRUCTURE_KEYS,
    ]),
    updateBellPeriod: useSchoolMutation(updateBellPeriodServerFn, [
      SCHOOL_KEYS.bellPeriods,
      ...STRUCTURE_KEYS,
    ]),
    deleteBellPeriod: useSchoolMutation(deleteBellPeriodServerFn, [
      SCHOOL_KEYS.bellPeriods,
      ...STRUCTURE_KEYS,
    ]),

    createCalendarEvent: useSchoolMutation(createCalendarEventServerFn, [
      SCHOOL_KEYS.calendar,
    ]),
    updateCalendarEvent: useSchoolMutation(updateCalendarEventServerFn, [
      SCHOOL_KEYS.calendar,
    ]),
    deleteCalendarEvent: useSchoolMutation(deleteCalendarEventServerFn, [
      SCHOOL_KEYS.calendar,
    ]),

    createGradingScale: useSchoolMutation(createGradingScaleServerFn, [
      SCHOOL_KEYS.grading,
    ]),
    updateGradingScale: useSchoolMutation(updateGradingScaleServerFn, [
      SCHOOL_KEYS.grading,
    ]),
    saveGradingBand: useSchoolMutation(saveGradingBandServerFn, [
      SCHOOL_KEYS.grading,
    ]),
    deleteGradingBand: useSchoolMutation(deleteGradingBandServerFn, [
      SCHOOL_KEYS.grading,
    ]),

    createPromotionRule: useSchoolMutation(createPromotionRuleServerFn, [
      SCHOOL_KEYS.promotionRules,
    ]),
    updatePromotionRule: useSchoolMutation(updatePromotionRuleServerFn, [
      SCHOOL_KEYS.promotionRules,
    ]),
    deletePromotionRule: useSchoolMutation(deletePromotionRuleServerFn, [
      SCHOOL_KEYS.promotionRules,
    ]),
  }
}

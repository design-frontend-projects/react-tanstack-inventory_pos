// Plain-data default catalog for a new school tenant. Free of React, Lucide, and
// Prisma imports so it is safe to import from the `tsx prisma/seed.ts` runner, the
// server provisioning service, and the client onboarding wizard alike.
//
// These are *seed defaults*, not the runtime source of truth: once a tenant is
// provisioned the rows in the database are authoritative and editable from
// School Setup.

export type GradeLevelDefault = {
  code: string
  name: string
  nameAr: string
  stageCode: string
  sequence: number
  minAge: number
  maxAge: number
}

export const DEFAULT_GRADE_LEVELS: ReadonlyArray<GradeLevelDefault> = [
  {
    code: 'KG1',
    name: 'Kindergarten 1',
    nameAr: 'روضة أولى',
    stageCode: 'kindergarten',
    sequence: 1,
    minAge: 3,
    maxAge: 4,
  },
  {
    code: 'KG2',
    name: 'Kindergarten 2',
    nameAr: 'روضة ثانية',
    stageCode: 'kindergarten',
    sequence: 2,
    minAge: 4,
    maxAge: 5,
  },
  {
    code: 'G1',
    name: 'Grade 1',
    nameAr: 'الصف الأول',
    stageCode: 'primary',
    sequence: 3,
    minAge: 5,
    maxAge: 7,
  },
  {
    code: 'G2',
    name: 'Grade 2',
    nameAr: 'الصف الثاني',
    stageCode: 'primary',
    sequence: 4,
    minAge: 6,
    maxAge: 8,
  },
  {
    code: 'G3',
    name: 'Grade 3',
    nameAr: 'الصف الثالث',
    stageCode: 'primary',
    sequence: 5,
    minAge: 7,
    maxAge: 9,
  },
  {
    code: 'G4',
    name: 'Grade 4',
    nameAr: 'الصف الرابع',
    stageCode: 'primary',
    sequence: 6,
    minAge: 8,
    maxAge: 10,
  },
  {
    code: 'G5',
    name: 'Grade 5',
    nameAr: 'الصف الخامس',
    stageCode: 'primary',
    sequence: 7,
    minAge: 9,
    maxAge: 11,
  },
  {
    code: 'G6',
    name: 'Grade 6',
    nameAr: 'الصف السادس',
    stageCode: 'middle',
    sequence: 8,
    minAge: 10,
    maxAge: 12,
  },
  {
    code: 'G7',
    name: 'Grade 7',
    nameAr: 'الصف السابع',
    stageCode: 'middle',
    sequence: 9,
    minAge: 11,
    maxAge: 13,
  },
  {
    code: 'G8',
    name: 'Grade 8',
    nameAr: 'الصف الثامن',
    stageCode: 'middle',
    sequence: 10,
    minAge: 12,
    maxAge: 14,
  },
  {
    code: 'G9',
    name: 'Grade 9',
    nameAr: 'الصف التاسع',
    stageCode: 'secondary',
    sequence: 11,
    minAge: 13,
    maxAge: 15,
  },
  {
    code: 'G10',
    name: 'Grade 10',
    nameAr: 'الصف العاشر',
    stageCode: 'secondary',
    sequence: 12,
    minAge: 14,
    maxAge: 16,
  },
  {
    code: 'G11',
    name: 'Grade 11',
    nameAr: 'الصف الحادي عشر',
    stageCode: 'secondary',
    sequence: 13,
    minAge: 15,
    maxAge: 17,
  },
  {
    code: 'G12',
    name: 'Grade 12',
    nameAr: 'الصف الثاني عشر',
    stageCode: 'secondary',
    sequence: 14,
    minAge: 16,
    maxAge: 18,
  },
]

export type BellPeriodDefault = {
  code: string
  name: string
  sequence: number
  startTime: string
  endTime: string
  periodType: string
  isInstructional: boolean
}

export const DEFAULT_BELL_PERIODS: ReadonlyArray<BellPeriodDefault> = [
  {
    code: 'P1',
    name: 'Period 1',
    sequence: 1,
    startTime: '08:00',
    endTime: '08:45',
    periodType: 'lesson',
    isInstructional: true,
  },
  {
    code: 'P2',
    name: 'Period 2',
    sequence: 2,
    startTime: '08:50',
    endTime: '09:35',
    periodType: 'lesson',
    isInstructional: true,
  },
  {
    code: 'BRK1',
    name: 'Morning Break',
    sequence: 3,
    startTime: '09:35',
    endTime: '09:55',
    periodType: 'break',
    isInstructional: false,
  },
  {
    code: 'P3',
    name: 'Period 3',
    sequence: 4,
    startTime: '09:55',
    endTime: '10:40',
    periodType: 'lesson',
    isInstructional: true,
  },
  {
    code: 'P4',
    name: 'Period 4',
    sequence: 5,
    startTime: '10:45',
    endTime: '11:30',
    periodType: 'lesson',
    isInstructional: true,
  },
  {
    code: 'LUNCH',
    name: 'Lunch',
    sequence: 6,
    startTime: '11:30',
    endTime: '12:10',
    periodType: 'break',
    isInstructional: false,
  },
  {
    code: 'P5',
    name: 'Period 5',
    sequence: 7,
    startTime: '12:10',
    endTime: '12:55',
    periodType: 'lesson',
    isInstructional: true,
  },
  {
    code: 'P6',
    name: 'Period 6',
    sequence: 8,
    startTime: '13:00',
    endTime: '13:45',
    periodType: 'lesson',
    isInstructional: true,
  },
  {
    code: 'P7',
    name: 'Period 7',
    sequence: 9,
    startTime: '13:50',
    endTime: '14:35',
    periodType: 'lesson',
    isInstructional: true,
  },
]

export type GradingBandDefault = {
  gradeLabel: string
  minPercent: number
  maxPercent: number
  gpaPoint: number
  remark: string
  isPassing: boolean
  displayOrder: number
}

// A–F with 4.0 GPA points, the most widely recognised default. Tenants on a
// different system edit these bands rather than replacing the scale.
export const DEFAULT_GRADING_BANDS: ReadonlyArray<GradingBandDefault> = [
  {
    gradeLabel: 'A+',
    minPercent: 95,
    maxPercent: 100,
    gpaPoint: 4,
    remark: 'Outstanding',
    isPassing: true,
    displayOrder: 0,
  },
  {
    gradeLabel: 'A',
    minPercent: 90,
    maxPercent: 94.99,
    gpaPoint: 3.7,
    remark: 'Excellent',
    isPassing: true,
    displayOrder: 1,
  },
  {
    gradeLabel: 'B+',
    minPercent: 85,
    maxPercent: 89.99,
    gpaPoint: 3.3,
    remark: 'Very good',
    isPassing: true,
    displayOrder: 2,
  },
  {
    gradeLabel: 'B',
    minPercent: 80,
    maxPercent: 84.99,
    gpaPoint: 3,
    remark: 'Good',
    isPassing: true,
    displayOrder: 3,
  },
  {
    gradeLabel: 'C+',
    minPercent: 75,
    maxPercent: 79.99,
    gpaPoint: 2.7,
    remark: 'Above average',
    isPassing: true,
    displayOrder: 4,
  },
  {
    gradeLabel: 'C',
    minPercent: 70,
    maxPercent: 74.99,
    gpaPoint: 2.3,
    remark: 'Average',
    isPassing: true,
    displayOrder: 5,
  },
  {
    gradeLabel: 'D+',
    minPercent: 65,
    maxPercent: 69.99,
    gpaPoint: 2,
    remark: 'Below average',
    isPassing: true,
    displayOrder: 6,
  },
  {
    gradeLabel: 'D',
    minPercent: 50,
    maxPercent: 64.99,
    gpaPoint: 1.5,
    remark: 'Pass',
    isPassing: true,
    displayOrder: 7,
  },
  {
    gradeLabel: 'F',
    minPercent: 0,
    maxPercent: 49.99,
    gpaPoint: 0,
    remark: 'Fail',
    isPassing: false,
    displayOrder: 8,
  },
]

export type FeeCategoryDefault = {
  code: string
  name: string
  nameAr: string
  categoryType: string
  frequencyCode: string
  isRefundable: boolean
  isMandatory: boolean
  displayOrder: number
}

export const DEFAULT_FEE_CATEGORIES: ReadonlyArray<FeeCategoryDefault> = [
  {
    code: 'TUITION',
    name: 'Tuition Fee',
    nameAr: 'الرسوم الدراسية',
    categoryType: 'tuition',
    frequencyCode: 'term',
    isRefundable: true,
    isMandatory: true,
    displayOrder: 1,
  },
  {
    code: 'REG',
    name: 'Registration Fee',
    nameAr: 'رسوم التسجيل',
    categoryType: 'registration',
    frequencyCode: 'once',
    isRefundable: false,
    isMandatory: true,
    displayOrder: 2,
  },
  {
    code: 'BOOKS',
    name: 'Books & Stationery',
    nameAr: 'الكتب والقرطاسية',
    categoryType: 'materials',
    frequencyCode: 'annual',
    isRefundable: false,
    isMandatory: true,
    displayOrder: 3,
  },
  {
    code: 'UNIFORM',
    name: 'Uniform',
    nameAr: 'الزي المدرسي',
    categoryType: 'materials',
    frequencyCode: 'annual',
    isRefundable: false,
    isMandatory: false,
    displayOrder: 4,
  },
  {
    code: 'TRANSPORT',
    name: 'Transport Fee',
    nameAr: 'رسوم النقل',
    categoryType: 'transport',
    frequencyCode: 'monthly',
    isRefundable: true,
    isMandatory: false,
    displayOrder: 5,
  },
  {
    code: 'ACTIVITY',
    name: 'Activity Fee',
    nameAr: 'رسوم الأنشطة',
    categoryType: 'activity',
    frequencyCode: 'annual',
    isRefundable: false,
    isMandatory: false,
    displayOrder: 6,
  },
  {
    code: 'EXAM',
    name: 'Examination Fee',
    nameAr: 'رسوم الامتحانات',
    categoryType: 'exam',
    frequencyCode: 'term',
    isRefundable: false,
    isMandatory: true,
    displayOrder: 7,
  },
  {
    code: 'LATE',
    name: 'Late Payment Fee',
    nameAr: 'غرامة التأخير',
    categoryType: 'penalty',
    frequencyCode: 'once',
    isRefundable: false,
    isMandatory: false,
    displayOrder: 8,
  },
]

export type InquirySourceDefault = {
  code: string
  name: string
  channelCode: string
  displayOrder: number
}

export const DEFAULT_INQUIRY_SOURCES: ReadonlyArray<InquirySourceDefault> = [
  { code: 'WALK_IN', name: 'Walk-in', channelCode: 'direct', displayOrder: 1 },
  { code: 'PHONE', name: 'Phone Call', channelCode: 'phone', displayOrder: 2 },
  { code: 'WEBSITE', name: 'Website', channelCode: 'web', displayOrder: 3 },
  {
    code: 'REFERRAL',
    name: 'Parent Referral',
    channelCode: 'referral',
    displayOrder: 4,
  },
  {
    code: 'SOCIAL',
    name: 'Social Media',
    channelCode: 'social',
    displayOrder: 5,
  },
  {
    code: 'EVENT',
    name: 'Open Day / Event',
    channelCode: 'event',
    displayOrder: 6,
  },
]

export type MessageTemplateDefault = {
  code: string
  name: string
  channelCode: string
  languageCode: string
  subject: string
  bodyTemplate: string
  categoryCode: string
  variables: ReadonlyArray<string>
}

export const DEFAULT_MESSAGE_TEMPLATES: ReadonlyArray<MessageTemplateDefault> =
  [
    {
      code: 'ATTENDANCE_ABSENT',
      name: 'Absence Alert',
      channelCode: 'sms',
      languageCode: 'en',
      subject: 'Absence notice',
      bodyTemplate:
        'Dear {{guardianName}}, {{studentName}} was marked absent today. Please contact the school office if this is unexpected.',
      categoryCode: 'attendance',
      variables: ['guardianName', 'studentName'],
    },
    {
      code: 'FEE_REMINDER',
      name: 'Fee Reminder',
      channelCode: 'email',
      languageCode: 'en',
      subject: 'Outstanding school fees',
      bodyTemplate:
        'Dear {{guardianName}}, the fees for {{studentName}} are due. Please settle the outstanding balance at your earliest convenience.',
      categoryCode: 'finance',
      variables: ['guardianName', 'studentName'],
    },
    {
      code: 'EXAM_SCHEDULE',
      name: 'Exam Schedule',
      channelCode: 'email',
      languageCode: 'en',
      subject: 'Upcoming examinations',
      bodyTemplate:
        'Dear {{guardianName}}, the examination schedule for {{studentName}} has been published. Please check the parent portal for details.',
      categoryCode: 'academics',
      variables: ['guardianName', 'studentName'],
    },
    {
      code: 'REPORT_CARD_PUBLISHED',
      name: 'Report Card Published',
      channelCode: 'email',
      languageCode: 'en',
      subject: 'Report card available',
      bodyTemplate:
        'Dear {{guardianName}}, the report card for {{studentName}} is now available on the parent portal.',
      categoryCode: 'academics',
      variables: ['guardianName', 'studentName'],
    },
    {
      code: 'HEALTH_INCIDENT',
      name: 'Health Incident',
      channelCode: 'sms',
      languageCode: 'en',
      subject: 'Clinic visit',
      bodyTemplate:
        'Dear {{guardianName}}, {{studentName}} visited the school clinic today. Our nurse will contact you with details.',
      categoryCode: 'health',
      variables: ['guardianName', 'studentName'],
    },
    {
      code: 'DISCIPLINE_INCIDENT',
      name: 'Behaviour Notice',
      channelCode: 'email',
      languageCode: 'en',
      subject: 'Behaviour notice',
      bodyTemplate:
        'Dear {{guardianName}}, we would like to discuss a behaviour incident involving {{studentName}}. Please contact the school office.',
      categoryCode: 'discipline',
      variables: ['guardianName', 'studentName'],
    },
    {
      code: 'ADMISSION_DECISION',
      name: 'Admission Decision',
      channelCode: 'email',
      languageCode: 'en',
      subject: 'Admission application update',
      bodyTemplate:
        'Dear {{guardianName}}, there is an update on the admission application for {{studentName}}. Please check your email for the full decision letter.',
      categoryCode: 'admissions',
      variables: ['guardianName', 'studentName'],
    },
  ]

export type NotificationRuleDefault = {
  code: string
  name: string
  triggerCode: string
  templateCode: string
  channelCodes: ReadonlyArray<string>
  audienceCode: string
  delayMinutes: number
}

export const DEFAULT_NOTIFICATION_RULES: ReadonlyArray<NotificationRuleDefault> =
  [
    {
      code: 'ABSENCE_ALERT',
      name: 'Notify guardians of absence',
      triggerCode: 'attendance.absent',
      templateCode: 'ATTENDANCE_ABSENT',
      channelCodes: ['sms', 'in_app'],
      audienceCode: 'guardians',
      delayMinutes: 30,
    },
    {
      code: 'FEE_DUE',
      name: 'Fee reminder before due date',
      triggerCode: 'invoice.due_soon',
      templateCode: 'FEE_REMINDER',
      channelCodes: ['email', 'in_app'],
      audienceCode: 'guardians',
      delayMinutes: 0,
    },
    {
      code: 'FEE_OVERDUE',
      name: 'Fee overdue reminder',
      triggerCode: 'invoice.overdue',
      templateCode: 'FEE_REMINDER',
      channelCodes: ['email', 'sms'],
      audienceCode: 'guardians',
      delayMinutes: 0,
    },
    {
      code: 'EXAM_PUBLISHED',
      name: 'Exam schedule published',
      triggerCode: 'exam.scheduled',
      templateCode: 'EXAM_SCHEDULE',
      channelCodes: ['email', 'in_app'],
      audienceCode: 'guardians',
      delayMinutes: 0,
    },
    {
      code: 'RESULTS_PUBLISHED',
      name: 'Report cards published',
      triggerCode: 'results.published',
      templateCode: 'REPORT_CARD_PUBLISHED',
      channelCodes: ['email', 'in_app'],
      audienceCode: 'guardians',
      delayMinutes: 0,
    },
    {
      code: 'CLINIC_VISIT',
      name: 'Clinic visit alert',
      triggerCode: 'health.visit',
      templateCode: 'HEALTH_INCIDENT',
      channelCodes: ['sms'],
      audienceCode: 'guardians',
      delayMinutes: 0,
    },
    {
      code: 'BEHAVIOUR_NOTICE',
      name: 'Behaviour incident notice',
      triggerCode: 'discipline.incident',
      templateCode: 'DISCIPLINE_INCIDENT',
      channelCodes: ['email'],
      audienceCode: 'guardians',
      delayMinutes: 0,
    },
  ]

// Modules a school tenant should have switched on out of the box. The platform
// owner still controls availability per subscription plan; onboarding only
// enables what the plan already allows.
export const RECOMMENDED_MODULE_CODES: ReadonlyArray<string> = [
  'school',
  'crm',
  'finance',
  'hr',
  'inventory',
  'system_admin',
]

// Extensions the tenant opts into from School Settings → Modules.
export const SCHOOL_OPTIONAL_MODULE_CODES: ReadonlyArray<string> = [
  'school_transport',
  'school_library',
  'school_health',
  'school_discipline',
]

export type SchoolTypeOption = {
  code: string
  name: string
  description: string
}

export const SCHOOL_TYPE_OPTIONS: ReadonlyArray<SchoolTypeOption> = [
  {
    code: 'k12',
    name: 'K-12 School',
    description: 'Kindergarten through grade 12 under one roof.',
  },
  {
    code: 'kindergarten',
    name: 'Kindergarten / Nursery',
    description: 'Early years only.',
  },
  { code: 'primary', name: 'Primary School', description: 'Grades 1–6.' },
  {
    code: 'secondary',
    name: 'Secondary / High School',
    description: 'Grades 7–12.',
  },
  {
    code: 'international',
    name: 'International School',
    description: 'IB, British, or American curriculum.',
  },
  {
    code: 'vocational',
    name: 'Vocational / Technical',
    description: 'Trade and technical programmes.',
  },
  {
    code: 'religious',
    name: 'Religious School',
    description: 'Faith-based curriculum alongside academics.',
  },
]

export const CURRICULUM_OPTIONS: ReadonlyArray<string> = [
  'National',
  'British (IGCSE / A-Level)',
  'American (Common Core / AP)',
  'IB (PYP / MYP / DP)',
  'French',
  'Indian (CBSE / ICSE)',
  'Other',
]

'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getAccessToken } from '#/features/auth/browser-auth'
import { usePreferencesStore } from '#/features/preferences/preferences-store'

// Shared TanStack Query plumbing for the School module. Every school server
// function takes the same `{ accessToken, tenantId }` envelope, so these two
// helpers remove that boilerplate from the ~120 hooks in features/school and
// keep cache keys tenant-scoped (switching workspace never shows stale data).

export interface SchoolAuth {
  accessToken: string
  tenantId: string
}

export type SchoolServerFn<TInput, TResult> = (opts: {
  data: TInput
}) => Promise<TResult>

async function requireAccessToken(): Promise<string> {
  const accessToken = await getAccessToken()
  if (!accessToken) {
    throw new Error('You must be signed in to use the School module.')
  }

  return accessToken
}

export function useSchoolTenantId(): string | null {
  return usePreferencesStore((state) => state.activeTenantId)
}

// `TData` is inferred straight from the server function's own input type, and
// callers pass everything except the auth envelope. Inferring through an
// intersection (`TInput & SchoolAuth`) would collapse TInput to the whole
// object and force callers to re-supply the token.
export type SchoolInput<TData> = Omit<TData, keyof SchoolAuth>

export function useSchoolQuery<TData extends SchoolAuth, TResult>(
  keyParts: ReadonlyArray<unknown>,
  serverFn: SchoolServerFn<TData, TResult>,
  input?: SchoolInput<TData>,
  options: { enabled?: boolean; staleTimeMs?: number } = {},
) {
  const tenantId = useSchoolTenantId()

  return useQuery({
    queryKey: ['school', ...keyParts, tenantId, input ?? null],
    enabled: Boolean(tenantId) && options.enabled !== false,
    staleTime: options.staleTimeMs,
    queryFn: async () =>
      serverFn({
        data: {
          ...(input ?? {}),
          accessToken: await requireAccessToken(),
          tenantId: tenantId as string,
        } as TData,
      }),
  })
}

// Mutations invalidate whole key prefixes (`['school', 'students', tenantId]`)
// so a write refreshes every list/detail view built on that data.
export function useSchoolMutation<TData extends SchoolAuth, TResult>(
  serverFn: SchoolServerFn<TData, TResult>,
  invalidatePrefixes: ReadonlyArray<string>,
) {
  const queryClient = useQueryClient()
  const tenantId = useSchoolTenantId()

  return useMutation({
    mutationFn: async (input: SchoolInput<TData>) => {
      if (!tenantId) {
        throw new Error('Select a workspace before changing school data.')
      }

      return serverFn({
        data: {
          ...input,
          accessToken: await requireAccessToken(),
          tenantId,
        } as TData,
      })
    },
    onSuccess: () => {
      for (const prefix of invalidatePrefixes) {
        queryClient.invalidateQueries({ queryKey: ['school', prefix] })
      }
    },
  })
}

// Cache-key prefixes, kept in one place so a mutation cannot invalidate a
// mistyped key that silently never refreshes.
export const SCHOOL_KEYS = {
  reference: 'reference',
  profile: 'profile',
  campuses: 'campuses',
  years: 'academic-years',
  terms: 'terms',
  grades: 'grade-levels',
  classes: 'classes',
  sections: 'sections',
  subjects: 'subjects',
  rooms: 'rooms',
  bellPeriods: 'bell-periods',
  calendar: 'calendar',
  grading: 'grading',
  promotionRules: 'promotion-rules',
  onboarding: 'onboarding',
  inquiries: 'inquiries',
  inquirySources: 'inquiry-sources',
  applications: 'applications',
  documents: 'documents',
  scheduling: 'scheduling',
  enrollments: 'enrollments',
  pipeline: 'pipeline',
  students: 'students',
  guardians: 'guardians',
  transfers: 'transfers',
  attendance: 'attendance',
  staffAttendance: 'staff-attendance',
  exceptions: 'attendance-exceptions',
  timetable: 'timetable',
  substitutions: 'substitutions',
  assessments: 'assessments',
  exams: 'exams',
  grades_entry: 'grade-entry',
  reportCards: 'report-cards',
  promotions: 'promotions',
  feeCategories: 'fee-categories',
  feeStructures: 'fee-structures',
  discounts: 'discount-rules',
  penalties: 'penalty-rules',
  scholarships: 'scholarships',
  invoices: 'invoices',
  payments: 'payments',
  refunds: 'refunds',
  financeDashboard: 'finance-dashboard',
  stockIssues: 'stock-issues',
  itemUsage: 'item-usage',
  assets: 'assets',
  purchaseRequests: 'purchase-requests',
  templates: 'templates',
  announcements: 'announcements',
  messages: 'messages',
  campaigns: 'campaigns',
  tickets: 'tickets',
  notificationRules: 'notification-rules',
  routes: 'routes',
  buses: 'buses',
  transportAssignments: 'transport-assignments',
  books: 'books',
  libraryIssues: 'library-issues',
  health: 'health',
  discipline: 'discipline',
  staff: 'staff',
  assignments: 'assignments',
  contracts: 'contracts',
  leave: 'leave',
  payroll: 'payroll',
  dashboard: 'dashboard',
  reports: 'reports',
} as const

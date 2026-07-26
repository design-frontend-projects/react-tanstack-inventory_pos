# 010 — School Management Module

Vertical education module for the multi-tenant ERP. Activated per tenant through the
existing module catalog (`modules` / `tenant_modules`) when the tenant's business
activity is `school`. Reuses Finance, HR, Inventory, CRM, Notifications, Files, Audit,
Settings and Approvals rather than duplicating them.

## 1. Module architecture

```
client (routes/_app/school/**)
  → feature workspace (features/school/*-workspace.tsx)
    → query hook (features/school/use-*.ts)
      → server function (features/school/*-server-functions.ts)   [Zod validated]
        → guard chain: getCurrentUserContext → requireTenantAccess → requirePermission
          → service (server/school/*-service.ts)                  [business rules + audit]
            → repo (server/repos/school-*-repo.ts)                [Prisma, tenant-scoped]
```

Every school table carries `tenant_id`; every repo filters on it; every server function
chains the three guards. There is no other isolation layer.

### Cross-module boundaries

School never writes to another module's tables directly. It stores **link columns**
(plain `uuid`, no FK) and calls the owning module's service:

| Concern                                    | Owning module                     | Link                                                        |
| ------------------------------------------ | --------------------------------- | ----------------------------------------------------------- |
| Staff, teachers, contracts, payroll, leave | HR (`hr_*`)                       | `school_staff_profile.employee_id`, `school_payroll_link`   |
| Fee revenue, GL posting, receipts          | Finance (`fin_*`)                 | `school_student_invoice.fin_invoice_id`, `journal_entry_id` |
| Books / uniforms / assets stock            | Inventory (`products`, `stock_*`) | `school_item_usage.product_id`, `school_stock_issue`        |
| Inquiries, campaigns, tickets              | CRM (`crm_*`)                     | `school_inquiry.crm_customer_id`, `school_campaign_link`    |
| SMS / email / in-app                       | Notifications                     | `school_notification_rule` → notification service           |
| Documents                                  | Files                             | `school_student_document.file_path`                         |
| Approvals (scholarship, withdrawal)        | Approval engine                   | `approval_request_id`                                       |
| Audit                                      | `audit_logs`                      | `createAuditLog` in every mutating service                  |

## 2. Folder structure

```
prisma/schema.prisma                     +75 school_* models, DocumentType additions
prisma/migrations/2026….._school_management_v1/migration.sql

src/server/school/
  school-dto.ts                serializers (Decimal → string)
  provisioning-service.ts      new-school-tenant default setup
  setup-service.ts             years, terms, grades, classes, sections, subjects, rooms
  calendar-service.ts          calendar events, holidays, bell periods
  admissions-service.ts        inquiry → application → interview/test → enrollment
  student-service.ts           student master, guardians, documents, transfers
  attendance-service.ts        sessions, student/staff marks, exceptions, alerts
  timetable-service.ts         slots + conflict detection + substitution
  exam-service.ts              exams, assessments, grade entry, report cards
  grading-engine.ts            % → band/GPA, weighted totals, pass/fail   (pure)
  promotion-engine.ts          promotion/retention decision                (pure)
  fee-engine.ts                fee structure → invoice schedule + discounts (pure)
  finance-service.ts           invoices, payments, scholarships, refunds, aging
  staff-service.ts             school staff profiles + teacher assignments
  inventory-service.ts         issues to student/staff, asset assignment
  communication-service.ts     parent messages, announcements, templates
  transport-service.ts / library-service.ts / health-service.ts / discipline-service.ts
  reports-service.ts           dashboards + analytics aggregates

src/server/repos/school-*-repo.ts        one repo per aggregate group
src/features/school/                     validation, server functions, hooks, workspaces
src/routes/_app/school/**                thin route wrappers
```

## 3. Data model plan

75 tables, all `tenant_id`-scoped, soft-deleted (`deleted_at`), audited
(`created_by/updated_by/deleted_by`, `version_number`). Grouped:

- **Setup (14)** `school_tenant_profile`, `school_campus`, `school_academic_year`,
  `school_term`, `school_grade_level`, `school_class`, `school_section`,
  `school_subject`, `school_room`, `school_calendar_event`, `school_bell_period`,
  `school_grading_scale`, `school_grading_band`, `school_promotion_rule`
- **Admissions (8)** `school_inquiry_source`, `school_inquiry`, `school_application`,
  `school_application_document`, `school_interview`, `school_test`, `school_enrollment`,
  `school_application_status_history`
- **Students (7)** `school_student`, `school_guardian`, `school_student_guardian`,
  `school_student_document`, `school_student_health_profile`, `school_student_transfer`,
  `school_student_status_history`
- **Attendance (4)** `school_attendance_session`, `school_student_attendance`,
  `school_staff_attendance`, `school_attendance_exception`
- **Academics (9)** `school_timetable`, `school_timetable_substitution`, `school_exam`,
  `school_exam_subject`, `school_assessment`, `school_grade_entry`,
  `school_report_card`, `school_report_card_line`, `school_promotion_result`
- **Finance (11)** `school_fee_category`, `school_fee_structure`,
  `school_fee_structure_line`, `school_student_invoice`, `school_student_invoice_item`,
  `school_fee_installment`, `school_student_payment`, `school_scholarship`,
  `school_discount_rule`, `school_fee_penalty_rule`, `school_fee_refund`
- **HR link (5)** `school_staff_profile`, `school_teacher_assignment`,
  `school_staff_contract`, `school_leave_request`, `school_payroll_link`
- **Inventory link (4)** `school_item_usage`, `school_asset_assignment`,
  `school_stock_issue`, `school_purchase_request_link`
- **CRM link (4)** `school_parent_message`, `school_message_template`,
  `school_campaign_link`, `school_support_ticket_link`
- **Optional (9)** `school_transport_route`, `school_transport_stop`, `school_bus`,
  `school_transport_assignment`, `school_library_book`, `school_library_issue`,
  `school_health_note`, `school_discipline_record`, `school_notification_rule`

## 4. Permissions plan

Roles (`school:` prefixed, tenant-assignable, ranked): `school:principal` (85),
`school:academic_manager` (75), `school:admissions_officer` (60),
`school:accountant` (60), `school:registrar` (65), `school:teacher` (45),
`school:class_teacher` (50), `school:librarian` (35), `school:nurse` (35),
`school:transport_coordinator` (35), `school:parent` (10), `school:student` (5).

Permissions (`school.*`), enforced in UI (nav `permissions`), server functions
(`requirePermission`), and services:
`setup.view|manage`, `admissions.view|create|approve`, `students.view|manage`,
`attendance.view|mark`, `academics.view|manage`, `exams.manage`, `grades.enter`,
`grades.publish`, `finance.view|manage`, `hr.view|manage`, `inventory.view|manage`,
`crm.view|send`, `transport.manage`, `library.manage`, `health.manage`,
`discipline.manage`, `reports.view`, `settings.manage`.

`school:teacher` additionally passes a **scope check** in the service layer: grade
entry and attendance marking are rejected unless an active
`school_teacher_assignment` links the actor's staff profile to the class/section/subject.

## 5. Onboarding & module activation

1. Sign-up captures activity `school` (new `owner_activity_options` row).
2. `completeOwnerRegistration` provisions the default subscription then calls
   `provisionSchoolTenant(tenantId, actorId, options)` when the activity is `school`.
3. Provisioning is **idempotent** and seeds: school profile, primary campus,
   current academic year + 3 terms, 13 grade levels, one class + section per grade,
   core subjects, default grading scale (A–F with GPA), promotion rule, fee categories,
   bell periods, inquiry sources, message templates, notification rules — and enables
   the recommended `tenant_modules` rows (school, crm, finance, hr, inventory).
4. `/school/onboarding` renders a stepper that re-runs/edits any step, plus the module
   selection screen writing `tenant_modules`.

## 6. Reports & analytics

`reports-service.ts` exposes pre-aggregated payloads (single round trip per dashboard):
executive KPIs, admissions funnel by stage/source, attendance rate by class/day,
grade distribution + subject averages, fee collection + aging buckets, staff load,
inventory usage, communication delivery. Heavy lists are paginated; dashboards use
`groupBy`/`count` rather than row hydration.

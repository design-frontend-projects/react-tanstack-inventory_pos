// Canonical, code-defined catalog of lookup TYPES and their seeded system
// values. The DB (`lkp_lookup_types`, `lkp_lookup_values`) is seeded from this
// file by `prisma/seed.ts` — edit here, then re-seed. Do not hand-edit rows.
//
// Three kinds of type live here:
//   OPEN  (sourceKind 'generic') — values in lkp_lookup_values; tenants add
//                                  their own and hide/rename the seeded ones.
//   ALIAS (sourceKind 'table' | 'geo') — values read from a table that already
//                                  exists (pod_incoterms, fin_tax_codes,
//                                  lkp_countries…). Zero data duplication;
//                                  registering them here is what gives those
//                                  tables a UI and a <LookupSelect>.
// LOCKED types (sourceKind 'enum') are generated into lookup-enum-mirrors.ts
// from the Prisma enums and merged in below.
//
// React-free and Prisma-free on purpose: `tsx prisma/seed.ts` imports it.

import {
  ENUM_LOOKUP_TYPES,
  ENUM_LOOKUP_TYPE_CODES,
} from '#/features/lookups/lookup-enum-mirrors'
import type { EnumLookupTypeCode } from '#/features/lookups/lookup-enum-mirrors'
import type { LookupSourceKind } from '#/features/lookups/lookup-types'

export const LOOKUP_MODULE_KEYS = [
  'org',
  'party',
  'address',
  'product',
  'inventory',
  'sales',
  'pos',
  'purchase',
  'finance',
  'crm',
  'hr',
  'restaurant',
  'school',
  'logistics',
  'platform',
  'system',
] as const

export type LookupModuleKey = (typeof LOOKUP_MODULE_KEYS)[number]

export interface LookupTypeDefinition {
  code: string
  name: string
  nameAr: string | null
  description: string | null
  moduleKey: LookupModuleKey
  sourceKind: LookupSourceKind
  sourceRef: string | null
  isLocked: boolean
  isHierarchical: boolean
  allowTenantValues: boolean
  allowHide: boolean
  allowRename: boolean
  icon: string | null
}

export interface LookupValueDefinition {
  typeCode: string
  code: string
  label: string
  labelAr: string | null
  isDefault?: boolean
  color?: string | null
}

// --- type codes --------------------------------------------------------------
// String tuples only. The definition arrays below are *annotated*, never
// `as const`: a ~380-element object literal type would materially worsen an
// already-strained typecheck (see tsconfig.lookups.json).

export const OPEN_LOOKUP_TYPE_CODES = [
  // org
  'org.legal_form',
  'org.business_type',
  'org.company_size',
  'org.ownership_type',
  'org.branch_type',
  // party
  'party.title',
  'party.gender',
  'party.marital_status',
  'party.id_document_type',
  'party.relationship',
  'party.religion',
  'party.blood_group',
  'party.contact_method',
  // address
  'address.building_type',
  // product
  'product.condition',
  'product.color',
  'product.size',
  'product.material',
  'product.season',
  'product.hazard_class',
  'product.storage_condition',
  'product.shelf_life_basis',
  'product.hs_code_group',
  'product.certification',
  // inventory
  'inventory.count_variance_reason',
  'inventory.damage_reason',
  'inventory.scrap_reason',
  'inventory.putaway_strategy',
  'inventory.picking_strategy',
  'inventory.abc_class',
  'inventory.handling_unit',
  // sales
  'sales.channel',
  'sales.customer_group',
  'sales.price_tier',
  'sales.delivery_method',
  'sales.lost_reason',
  'sales.commission_type',
  'sales.quote_status',
  // pos
  'pos.drawer_variance_reason',
  'pos.receipt_delivery',
  // purchase
  'purchase.supplier_status',
  'purchase.supplier_rating',
  'purchase.rfq_decline_reason',
  'purchase.inspection_result',
  'purchase.qc_defect_type',
  'purchase.shipping_mode',
  'purchase.freight_term',
  'purchase.lead_time_band',
  'purchase.approval_reason',
  // finance
  'finance.exchange_rate_type',
  'finance.journal_source',
  'finance.payment_channel',
  'finance.wallet_provider',
  'finance.bank_account_type',
  'finance.cheque_status',
  'finance.cost_center_type',
  'finance.expense_category',
  'finance.asset_category',
  'finance.depreciation_method',
  'finance.write_off_reason',
  'finance.credit_note_reason',
  'finance.budget_scenario',
  'finance.revenue_stream',
  // crm
  'crm.lead_source',
  'crm.lead_status',
  'crm.opportunity_stage',
  'crm.activity_type',
  'crm.churn_reason',
  'crm.satisfaction_rating',
  'crm.campaign_type',
  'crm.segment_kind',
  'crm.tag_group',
  'crm.ticket_category',
  'crm.complaint_type',
  'crm.loyalty_tier',
  // hr
  'hr.employment_type',
  'hr.contract_type',
  'hr.termination_reason',
  'hr.attendance_status',
  'hr.shift_type',
  'hr.overtime_type',
  'hr.leave_reason',
  'hr.salary_component_type',
  'hr.allowance_type',
  'hr.deduction_type',
  'hr.payroll_frequency',
  'hr.education_level',
  'hr.degree_field',
  'hr.skill_category',
  'hr.certification_type',
  'hr.performance_rating',
  'hr.competency_group',
  'hr.disciplinary_action',
  'hr.recruitment_stage',
  'hr.rejection_reason',
  'hr.recruitment_source',
  'hr.asset_category',
  'hr.expense_type',
  'hr.emergency_relation',
  'hr.visa_type',
  'hr.insurance_provider',
  'hr.bank_name',
  'hr.exit_interview_reason',
  // restaurant
  'res.allergen',
  'res.dietary_tag',
  'res.spice_level',
  'res.cooking_preference',
  'res.portion_size',
  'res.kitchen_station_type',
  'res.table_shape',
  'res.seating_area',
  'res.occasion',
  'res.complaint_reason',
  'res.wastage_reason',
  'res.courier_partner',
  // school
  'school.type',
  'school.curriculum',
  'school.inquiry_stage',
  'school.application_status',
  'school.student_status',
  'school.staff_type',
  'school.guardian_relation',
  'school.document_type',
  'school.exam_type',
  'school.fee_value_type',
  'school.fee_frequency',
  'school.payment_method',
  'school.message_channel',
  'school.message_category',
  'school.notification_trigger',
  'school.book_category',
  'school.grade_band',
  'school.discipline_type',
  'school.health_condition',
  'school.transport_stop_type',
  'school.withdrawal_reason',
  'school.scholarship_type',
  // logistics
  'logistics.shipment_status',
  'logistics.carrier',
  'logistics.service_level',
  'logistics.vehicle_type',
  'logistics.package_type',
  'logistics.delivery_failure_reason',
  'logistics.cod_status',
  'logistics.pod_type',
  // system
  'system.date_format',
  'system.time_format',
  'system.number_format',
  'system.week_start_day',
  'system.fiscal_year_start_month',
  'system.unit_system',
  'system.priority',
  'system.approval_status',
  'system.file_category',
  'system.integration_provider',
] as const

export const ALIAS_LOOKUP_TYPE_CODES = [
  'org.industry',
  'party.nationality',
  'party.preferred_language',
  'address.country',
  'address.state',
  'address.city',
  'address.area',
  'product.country_of_origin',
  'pos.payment_method',
  'pos.void_reason',
  'pos.discount_reason',
  'pos.refund_reason',
  'pos.price_override_reason',
  'pos.no_sale_reason',
  'purchase.document_status',
  'purchase.incoterm',
  'purchase.return_reason',
  'purchase.payment_method',
  'purchase.landed_cost_type',
  'purchase.debit_note_reason',
  'purchase.supplier_category',
  'finance.currency',
  'finance.account_class',
  'finance.account_type',
  'finance.tax_code',
  'finance.payment_term',
  'res.void_reason',
  'res.cancel_reason',
  'res.service_type',
  'logistics.delivery_zone',
  'system.country',
  'system.currency',
  'system.timezone',
  'system.language',
] as const

export type OpenLookupTypeCode = (typeof OPEN_LOOKUP_TYPE_CODES)[number]
export type AliasLookupTypeCode = (typeof ALIAS_LOOKUP_TYPE_CODES)[number]
export type LookupTypeCode =
  | EnumLookupTypeCode
  | OpenLookupTypeCode
  | AliasLookupTypeCode

// --- definition helpers ------------------------------------------------------

type OpenSpec = [
  code: OpenLookupTypeCode,
  moduleKey: LookupModuleKey,
  name: string,
  nameAr: string | null,
  options?: Partial<
    Pick<LookupTypeDefinition, 'description' | 'isHierarchical' | 'icon'>
  >,
]

type AliasSpec = [
  code: AliasLookupTypeCode,
  moduleKey: LookupModuleKey,
  name: string,
  nameAr: string | null,
  sourceKind: Extract<LookupSourceKind, 'table' | 'geo'>,
  sourceRef: string,
]

function openType([code, moduleKey, name, nameAr, options]: OpenSpec): LookupTypeDefinition {
  return {
    code,
    name,
    nameAr,
    description: options?.description ?? null,
    moduleKey,
    sourceKind: 'generic',
    sourceRef: null,
    isLocked: false,
    isHierarchical: options?.isHierarchical ?? false,
    allowTenantValues: true,
    allowHide: true,
    allowRename: true,
    icon: options?.icon ?? null,
  }
}

// An aliased type is read-only from the lookup screens: its values are owned by
// the module that already manages that table. Tenants may still hide, rename
// and reorder them for their own pickers.
function aliasType([
  code,
  moduleKey,
  name,
  nameAr,
  sourceKind,
  sourceRef,
]: AliasSpec): LookupTypeDefinition {
  return {
    code,
    name,
    nameAr,
    description: null,
    moduleKey,
    sourceKind,
    sourceRef,
    isLocked: true,
    isHierarchical: false,
    allowTenantValues: false,
    allowHide: true,
    allowRename: true,
    icon: null,
  }
}

const OPEN_TYPE_SPECS: Array<OpenSpec> = [
  ['org.legal_form', 'org', 'Legal Form', 'الشكل القانوني'],
  ['org.business_type', 'org', 'Business Type', 'نوع النشاط'],
  ['org.company_size', 'org', 'Company Size', 'حجم الشركة'],
  ['org.ownership_type', 'org', 'Ownership Type', 'نوع الملكية'],
  ['org.branch_type', 'org', 'Branch Type', 'نوع الفرع'],

  ['party.title', 'party', 'Title', 'اللقب'],
  ['party.gender', 'party', 'Gender', 'الجنس'],
  ['party.marital_status', 'party', 'Marital Status', 'الحالة الاجتماعية'],
  ['party.id_document_type', 'party', 'ID Document Type', 'نوع وثيقة الهوية'],
  ['party.relationship', 'party', 'Relationship', 'صلة القرابة'],
  ['party.religion', 'party', 'Religion', 'الديانة'],
  ['party.blood_group', 'party', 'Blood Group', 'فصيلة الدم'],
  ['party.contact_method', 'party', 'Preferred Contact Method', 'وسيلة التواصل المفضلة'],

  ['address.building_type', 'address', 'Building Type', 'نوع المبنى'],

  ['product.condition', 'product', 'Product Condition', 'حالة المنتج'],
  ['product.color', 'product', 'Colour', 'اللون'],
  ['product.size', 'product', 'Size', 'المقاس'],
  ['product.material', 'product', 'Material', 'الخامة'],
  ['product.season', 'product', 'Season', 'الموسم'],
  ['product.hazard_class', 'product', 'Hazard Class', 'فئة الخطورة'],
  ['product.storage_condition', 'product', 'Storage Condition', 'ظروف التخزين'],
  ['product.shelf_life_basis', 'product', 'Shelf Life Basis', 'أساس مدة الصلاحية'],
  ['product.hs_code_group', 'product', 'HS Code Group', 'مجموعة الترميز الجمركي'],
  ['product.certification', 'product', 'Certification', 'الشهادات'],

  ['inventory.count_variance_reason', 'inventory', 'Count Variance Reason', 'سبب فرق الجرد'],
  ['inventory.damage_reason', 'inventory', 'Damage Reason', 'سبب التلف'],
  ['inventory.scrap_reason', 'inventory', 'Scrap Reason', 'سبب الإتلاف'],
  ['inventory.putaway_strategy', 'inventory', 'Put-away Strategy', 'استراتيجية التخزين'],
  ['inventory.picking_strategy', 'inventory', 'Picking Strategy', 'استراتيجية التجميع'],
  ['inventory.abc_class', 'inventory', 'ABC Class', 'تصنيف ABC'],
  ['inventory.handling_unit', 'inventory', 'Handling Unit', 'وحدة المناولة'],

  ['sales.channel', 'sales', 'Sales Channel', 'قناة البيع'],
  ['sales.customer_group', 'sales', 'Customer Group', 'مجموعة العملاء'],
  ['sales.price_tier', 'sales', 'Price Tier', 'شريحة السعر'],
  ['sales.delivery_method', 'sales', 'Delivery Method', 'طريقة التسليم'],
  ['sales.lost_reason', 'sales', 'Lost Deal Reason', 'سبب خسارة الصفقة'],
  ['sales.commission_type', 'sales', 'Commission Type', 'نوع العمولة'],
  ['sales.quote_status', 'sales', 'Quotation Status', 'حالة عرض السعر'],

  ['pos.drawer_variance_reason', 'pos', 'Drawer Variance Reason', 'سبب فرق الدرج'],
  ['pos.receipt_delivery', 'pos', 'Receipt Delivery', 'تسليم الإيصال'],

  ['purchase.supplier_status', 'purchase', 'Supplier Status', 'حالة المورد'],
  ['purchase.supplier_rating', 'purchase', 'Supplier Rating', 'تقييم المورد'],
  ['purchase.rfq_decline_reason', 'purchase', 'RFQ Decline Reason', 'سبب رفض طلب العرض'],
  ['purchase.inspection_result', 'purchase', 'Inspection Result', 'نتيجة الفحص'],
  ['purchase.qc_defect_type', 'purchase', 'QC Defect Type', 'نوع عيب الجودة'],
  ['purchase.shipping_mode', 'purchase', 'Shipping Mode', 'وسيلة الشحن'],
  ['purchase.freight_term', 'purchase', 'Freight Term', 'شرط الشحن'],
  ['purchase.lead_time_band', 'purchase', 'Lead Time Band', 'شريحة مدة التوريد'],
  ['purchase.approval_reason', 'purchase', 'Approval Reason', 'سبب الاعتماد'],

  ['finance.exchange_rate_type', 'finance', 'Exchange Rate Type', 'نوع سعر الصرف'],
  ['finance.journal_source', 'finance', 'Journal Source', 'مصدر القيد'],
  ['finance.payment_channel', 'finance', 'Payment Channel', 'قناة الدفع'],
  ['finance.wallet_provider', 'finance', 'Wallet Provider', 'مزود المحفظة'],
  ['finance.bank_account_type', 'finance', 'Bank Account Type', 'نوع الحساب البنكي'],
  ['finance.cheque_status', 'finance', 'Cheque Status', 'حالة الشيك'],
  ['finance.cost_center_type', 'finance', 'Cost Centre Type', 'نوع مركز التكلفة'],
  ['finance.expense_category', 'finance', 'Expense Category', 'فئة المصروف'],
  ['finance.asset_category', 'finance', 'Asset Category', 'فئة الأصل'],
  ['finance.depreciation_method', 'finance', 'Depreciation Method', 'طريقة الإهلاك'],
  ['finance.write_off_reason', 'finance', 'Write-off Reason', 'سبب الإعدام'],
  ['finance.credit_note_reason', 'finance', 'Credit Note Reason', 'سبب الإشعار الدائن'],
  ['finance.budget_scenario', 'finance', 'Budget Scenario', 'سيناريو الموازنة'],
  ['finance.revenue_stream', 'finance', 'Revenue Stream', 'مصدر الإيراد'],

  ['crm.lead_source', 'crm', 'Lead Source', 'مصدر العميل المحتمل'],
  ['crm.lead_status', 'crm', 'Lead Status', 'حالة العميل المحتمل'],
  ['crm.opportunity_stage', 'crm', 'Opportunity Stage', 'مرحلة الفرصة'],
  ['crm.activity_type', 'crm', 'Activity Type', 'نوع النشاط'],
  ['crm.churn_reason', 'crm', 'Churn Reason', 'سبب فقد العميل'],
  ['crm.satisfaction_rating', 'crm', 'Satisfaction Rating', 'تقييم الرضا'],
  ['crm.campaign_type', 'crm', 'Campaign Type', 'نوع الحملة'],
  ['crm.segment_kind', 'crm', 'Segment Kind', 'نوع الشريحة'],
  ['crm.tag_group', 'crm', 'Tag Group', 'مجموعة الوسوم'],
  ['crm.ticket_category', 'crm', 'Ticket Category', 'فئة التذكرة'],
  ['crm.complaint_type', 'crm', 'Complaint Type', 'نوع الشكوى'],
  ['crm.loyalty_tier', 'crm', 'Loyalty Tier', 'مستوى الولاء'],

  ['hr.employment_type', 'hr', 'Employment Type', 'نوع التوظيف'],
  ['hr.contract_type', 'hr', 'Contract Type', 'نوع العقد'],
  ['hr.termination_reason', 'hr', 'Termination Reason', 'سبب إنهاء الخدمة'],
  ['hr.attendance_status', 'hr', 'Attendance Status', 'حالة الحضور'],
  ['hr.shift_type', 'hr', 'Shift Type', 'نوع الوردية'],
  ['hr.overtime_type', 'hr', 'Overtime Type', 'نوع العمل الإضافي'],
  ['hr.leave_reason', 'hr', 'Leave Reason', 'سبب الإجازة'],
  ['hr.salary_component_type', 'hr', 'Salary Component Type', 'نوع مكون الراتب'],
  ['hr.allowance_type', 'hr', 'Allowance Type', 'نوع البدل'],
  ['hr.deduction_type', 'hr', 'Deduction Type', 'نوع الخصم'],
  ['hr.payroll_frequency', 'hr', 'Payroll Frequency', 'دورية الرواتب'],
  ['hr.education_level', 'hr', 'Education Level', 'المستوى التعليمي'],
  ['hr.degree_field', 'hr', 'Field of Study', 'مجال الدراسة'],
  ['hr.skill_category', 'hr', 'Skill Category', 'فئة المهارة'],
  ['hr.certification_type', 'hr', 'Certification Type', 'نوع الشهادة'],
  ['hr.performance_rating', 'hr', 'Performance Rating', 'تقدير الأداء'],
  ['hr.competency_group', 'hr', 'Competency Group', 'مجموعة الجدارات'],
  ['hr.disciplinary_action', 'hr', 'Disciplinary Action', 'الإجراء التأديبي'],
  ['hr.recruitment_stage', 'hr', 'Recruitment Stage', 'مرحلة التوظيف'],
  ['hr.rejection_reason', 'hr', 'Rejection Reason', 'سبب الرفض'],
  ['hr.recruitment_source', 'hr', 'Recruitment Source', 'مصدر التوظيف'],
  ['hr.asset_category', 'hr', 'Employee Asset Category', 'فئة عهدة الموظف'],
  ['hr.expense_type', 'hr', 'Expense Type', 'نوع المصروف'],
  ['hr.emergency_relation', 'hr', 'Emergency Contact Relation', 'صلة جهة الطوارئ'],
  ['hr.visa_type', 'hr', 'Visa Type', 'نوع التأشيرة'],
  ['hr.insurance_provider', 'hr', 'Insurance Provider', 'شركة التأمين'],
  ['hr.bank_name', 'hr', 'Bank', 'البنك'],
  ['hr.exit_interview_reason', 'hr', 'Exit Interview Reason', 'سبب مقابلة الخروج'],

  ['res.allergen', 'restaurant', 'Allergen', 'مسببات الحساسية'],
  ['res.dietary_tag', 'restaurant', 'Dietary Tag', 'الوسم الغذائي'],
  ['res.spice_level', 'restaurant', 'Spice Level', 'درجة الحرارة'],
  ['res.cooking_preference', 'restaurant', 'Cooking Preference', 'درجة الطهي'],
  ['res.portion_size', 'restaurant', 'Portion Size', 'حجم الحصة'],
  ['res.kitchen_station_type', 'restaurant', 'Kitchen Station Type', 'نوع محطة المطبخ'],
  ['res.table_shape', 'restaurant', 'Table Shape', 'شكل الطاولة'],
  ['res.seating_area', 'restaurant', 'Seating Area', 'منطقة الجلوس'],
  ['res.occasion', 'restaurant', 'Occasion', 'المناسبة'],
  ['res.complaint_reason', 'restaurant', 'Complaint Reason', 'سبب الشكوى'],
  ['res.wastage_reason', 'restaurant', 'Wastage Reason', 'سبب الهدر'],
  ['res.courier_partner', 'restaurant', 'Courier Partner', 'شريك التوصيل'],

  ['school.type', 'school', 'School Type', 'نوع المدرسة'],
  ['school.curriculum', 'school', 'Curriculum', 'المنهج'],
  ['school.inquiry_stage', 'school', 'Inquiry Stage', 'مرحلة الاستفسار'],
  ['school.application_status', 'school', 'Application Status', 'حالة الطلب'],
  ['school.student_status', 'school', 'Student Status', 'حالة الطالب'],
  ['school.staff_type', 'school', 'Staff Type', 'نوع الموظف'],
  ['school.guardian_relation', 'school', 'Guardian Relation', 'صلة ولي الأمر'],
  ['school.document_type', 'school', 'Student Document Type', 'نوع مستند الطالب'],
  ['school.exam_type', 'school', 'Exam Type', 'نوع الاختبار'],
  ['school.fee_value_type', 'school', 'Fee Value Type', 'نوع قيمة الرسوم'],
  ['school.fee_frequency', 'school', 'Fee Frequency', 'دورية الرسوم'],
  ['school.payment_method', 'school', 'Payment Method', 'طريقة الدفع'],
  ['school.message_channel', 'school', 'Message Channel', 'قناة الرسالة'],
  ['school.message_category', 'school', 'Message Category', 'فئة الرسالة'],
  ['school.notification_trigger', 'school', 'Notification Trigger', 'مُشغّل الإشعار'],
  ['school.book_category', 'school', 'Library Category', 'فئة المكتبة'],
  ['school.grade_band', 'school', 'Grade Band', 'الشريحة الدراسية'],
  ['school.discipline_type', 'school', 'Discipline Type', 'نوع المخالفة'],
  ['school.health_condition', 'school', 'Health Condition', 'الحالة الصحية'],
  ['school.transport_stop_type', 'school', 'Transport Stop Type', 'نوع محطة النقل'],
  ['school.withdrawal_reason', 'school', 'Withdrawal Reason', 'سبب الانسحاب'],
  ['school.scholarship_type', 'school', 'Scholarship Type', 'نوع المنحة'],

  ['logistics.shipment_status', 'logistics', 'Shipment Status', 'حالة الشحنة'],
  ['logistics.carrier', 'logistics', 'Carrier', 'شركة الشحن'],
  ['logistics.service_level', 'logistics', 'Service Level', 'مستوى الخدمة'],
  ['logistics.vehicle_type', 'logistics', 'Vehicle Type', 'نوع المركبة'],
  ['logistics.package_type', 'logistics', 'Package Type', 'نوع الطرد'],
  ['logistics.delivery_failure_reason', 'logistics', 'Delivery Failure Reason', 'سبب فشل التوصيل'],
  ['logistics.cod_status', 'logistics', 'COD Status', 'حالة الدفع عند الاستلام'],
  ['logistics.pod_type', 'logistics', 'Proof of Delivery Type', 'نوع إثبات التسليم'],

  ['system.date_format', 'system', 'Date Format', 'صيغة التاريخ'],
  ['system.time_format', 'system', 'Time Format', 'صيغة الوقت'],
  ['system.number_format', 'system', 'Number Format', 'صيغة الأرقام'],
  ['system.week_start_day', 'system', 'Week Start Day', 'أول أيام الأسبوع'],
  ['system.fiscal_year_start_month', 'system', 'Fiscal Year Start', 'بداية السنة المالية'],
  ['system.unit_system', 'system', 'Unit System', 'نظام الوحدات'],
  ['system.priority', 'system', 'Priority', 'الأولوية'],
  ['system.approval_status', 'system', 'Approval Status', 'حالة الاعتماد'],
  ['system.file_category', 'system', 'File Category', 'فئة الملف'],
  ['system.integration_provider', 'system', 'Integration Provider', 'مزود التكامل'],
]

const ALIAS_TYPE_SPECS: Array<AliasSpec> = [
  ['org.industry', 'org', 'Industry / Activity', 'النشاط', 'table', 'owner_activity_options'],
  ['party.nationality', 'party', 'Nationality', 'الجنسية', 'geo', 'lkp_countries'],
  ['party.preferred_language', 'party', 'Preferred Language', 'اللغة المفضلة', 'table', 'lkp_languages'],
  ['address.country', 'address', 'Country', 'الدولة', 'geo', 'lkp_countries'],
  ['address.state', 'address', 'State / Governorate', 'المحافظة', 'geo', 'lkp_states'],
  ['address.city', 'address', 'City', 'المدينة', 'geo', 'lkp_cities'],
  ['address.area', 'address', 'Area / District', 'المنطقة', 'geo', 'lkp_areas'],
  ['product.country_of_origin', 'product', 'Country of Origin', 'بلد المنشأ', 'geo', 'lkp_countries'],

  ['pos.payment_method', 'pos', 'POS Payment Method', 'طريقة الدفع بنقطة البيع', 'table', 'pos_payment_methods'],
  ['pos.void_reason', 'pos', 'Void Reason', 'سبب الإلغاء', 'table', 'pos_reason_codes:VOID_SALE'],
  ['pos.discount_reason', 'pos', 'Discount Reason', 'سبب الخصم', 'table', 'pos_reason_codes:DISCOUNT'],
  ['pos.refund_reason', 'pos', 'Refund Reason', 'سبب الاسترداد', 'table', 'pos_reason_codes:REFUND'],
  ['pos.price_override_reason', 'pos', 'Price Override Reason', 'سبب تجاوز السعر', 'table', 'pos_reason_codes:PRICE_OVERRIDE'],
  ['pos.no_sale_reason', 'pos', 'No-Sale Reason', 'سبب فتح الدرج', 'table', 'pos_reason_codes:NO_SALE'],

  ['purchase.document_status', 'purchase', 'Purchasing Document Status', 'حالة مستند الشراء', 'table', 'pod_document_statuses'],
  ['purchase.incoterm', 'purchase', 'Incoterm', 'شروط التسليم', 'table', 'pod_incoterms'],
  ['purchase.return_reason', 'purchase', 'Purchase Return Reason', 'سبب مرتجع الشراء', 'table', 'pod_return_reasons'],
  ['purchase.payment_method', 'purchase', 'Supplier Payment Method', 'طريقة دفع المورد', 'table', 'pod_payment_methods'],
  ['purchase.landed_cost_type', 'purchase', 'Landed Cost Type', 'نوع التكلفة المستوردة', 'table', 'pod_landed_cost_types'],
  ['purchase.debit_note_reason', 'purchase', 'Debit Note Reason', 'سبب الإشعار المدين', 'table', 'pod_debit_note_reasons'],
  ['purchase.supplier_category', 'purchase', 'Supplier Category', 'فئة المورد', 'table', 'pod_supplier_categories'],

  ['finance.currency', 'finance', 'Currency', 'العملة', 'table', 'lkp_currencies'],
  ['finance.account_class', 'finance', 'Account Class', 'تصنيف الحساب', 'table', 'fin_account_classes'],
  ['finance.account_type', 'finance', 'Account Type', 'نوع الحساب', 'table', 'fin_account_types'],
  ['finance.tax_code', 'finance', 'Tax Code', 'الرمز الضريبي', 'table', 'fin_tax_codes'],
  ['finance.payment_term', 'finance', 'Payment Term', 'شروط السداد', 'table', 'fin_payment_terms'],

  ['res.void_reason', 'restaurant', 'Void Reason', 'سبب الإلغاء', 'table', 'res_void_reasons'],
  ['res.cancel_reason', 'restaurant', 'Cancellation Reason', 'سبب الإلغاء', 'table', 'res_cancel_reasons'],
  ['res.service_type', 'restaurant', 'Service Type', 'نوع الخدمة', 'table', 'res_service_types'],

  ['logistics.delivery_zone', 'logistics', 'Delivery Zone', 'منطقة التوصيل', 'geo', 'lkp_areas'],

  ['system.country', 'system', 'Country', 'الدولة', 'geo', 'lkp_countries'],
  ['system.currency', 'system', 'Currency', 'العملة', 'table', 'lkp_currencies'],
  ['system.timezone', 'system', 'Timezone', 'المنطقة الزمنية', 'table', 'lkp_timezones'],
  ['system.language', 'system', 'Language', 'اللغة', 'table', 'lkp_languages'],
]

export const LOOKUP_TYPE_DEFINITIONS: ReadonlyArray<LookupTypeDefinition> = [
  ...ENUM_LOOKUP_TYPES.map(
    (definition): LookupTypeDefinition => ({
      code: definition.code,
      name: definition.name,
      nameAr: definition.nameAr,
      description: null,
      moduleKey: definition.moduleKey as LookupModuleKey,
      sourceKind: 'enum',
      sourceRef: definition.sourceRef,
      // The enum owns membership; only presentation is editable.
      isLocked: true,
      isHierarchical: false,
      allowTenantValues: false,
      allowHide: true,
      allowRename: true,
      icon: null,
    }),
  ),
  ...OPEN_TYPE_SPECS.map(openType),
  ...ALIAS_TYPE_SPECS.map(aliasType),
]

export const LOOKUP_TYPE_CODES: ReadonlyArray<string> = [
  ...ENUM_LOOKUP_TYPE_CODES,
  ...OPEN_LOOKUP_TYPE_CODES,
  ...ALIAS_LOOKUP_TYPE_CODES,
]

export function getLookupTypeDefinition(
  code: string,
): LookupTypeDefinition | undefined {
  return LOOKUP_TYPE_DEFINITIONS.find((definition) => definition.code === code)
}

export function isLookupTypeCode(code: string): code is LookupTypeCode {
  return LOOKUP_TYPE_CODES.includes(code)
}

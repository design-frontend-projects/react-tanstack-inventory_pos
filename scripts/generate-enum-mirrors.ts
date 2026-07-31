/*
 * Generates `src/features/lookups/lookup-enum-mirrors.ts` from the Prisma enums
 * declared in `prisma/schema.prisma`.
 *
 *   pnpm tsx scripts/generate-enum-mirrors.ts
 *
 * Run MANUALLY whenever an enum gains or loses a member. Deriving the member
 * list from the schema (rather than re-typing it) is what keeps a LOCKED lookup
 * type honest: a lookup type can never claim a member the database will not
 * accept, and a new enum member cannot silently ship without a label.
 *
 * Curation lives here, in two maps:
 *   ENUM_TYPE_MAP  — which enums become lookup types, and under what code.
 *                    An enum absent from this map is deliberately not exposed.
 *   ARABIC_TERMS   — Arabic labels per member code. Missing entries emit null
 *                    and fall back to English at render time (merge rule 6),
 *                    which is correct behaviour, not a bug.
 */

import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const SCHEMA = fileURLToPath(new URL('../prisma/schema.prisma', import.meta.url))
const TARGET = fileURLToPath(
  new URL('../src/features/lookups/lookup-enum-mirrors.ts', import.meta.url),
)

// --- which enums become lookup types ----------------------------------------

interface EnumTypeSpec {
  code: string
  moduleKey: string
  name: string
  nameAr?: string
}

const ENUM_TYPE_MAP: Record<string, EnumTypeSpec> = {
  // system
  AppLocale: { code: 'system.app_locale', moduleKey: 'system', name: 'App Locale', nameAr: 'لغة التطبيق' },
  ThemeMode: { code: 'system.theme_mode', moduleKey: 'system', name: 'Theme Mode', nameAr: 'وضع المظهر' },
  TenantAccountStatus: { code: 'system.tenant_status', moduleKey: 'system', name: 'Workspace Status', nameAr: 'حالة المنشأة' },
  OwnerSubscriptionStatus: { code: 'system.subscription_status', moduleKey: 'system', name: 'Subscription Status', nameAr: 'حالة الاشتراك' },
  OwnerBillingCycle: { code: 'system.billing_cycle', moduleKey: 'system', name: 'Billing Cycle', nameAr: 'دورة الفوترة' },
  ProfileGlobalStatus: { code: 'system.profile_status', moduleKey: 'system', name: 'Profile Status', nameAr: 'حالة الملف الشخصي' },
  TenantUserStatus: { code: 'system.user_status', moduleKey: 'system', name: 'User Status', nameAr: 'حالة المستخدم' },
  InvitationStatus: { code: 'system.invitation_status', moduleKey: 'system', name: 'Invitation Status', nameAr: 'حالة الدعوة' },
  TenantRegistrationStatus: { code: 'system.registration_status', moduleKey: 'system', name: 'Registration Status', nameAr: 'حالة التسجيل' },
  PermissionKind: { code: 'system.permission_kind', moduleKey: 'system', name: 'Permission Kind', nameAr: 'نوع الصلاحية' },
  HttpMethod: { code: 'system.http_method', moduleKey: 'system', name: 'HTTP Method', nameAr: 'طريقة HTTP' },

  // product / catalog
  DocumentType: { code: 'system.document_type', moduleKey: 'system', name: 'Document Type', nameAr: 'نوع المستند' },
  ProductType: { code: 'product.type', moduleKey: 'product', name: 'Product Type', nameAr: 'نوع المنتج' },
  TrackingPolicy: { code: 'product.tracking_policy', moduleKey: 'product', name: 'Tracking Policy', nameAr: 'سياسة التتبع' },
  CostingMethod: { code: 'product.costing_method', moduleKey: 'product', name: 'Costing Method', nameAr: 'طريقة التكلفة' },
  ProductStatus: { code: 'product.status', moduleKey: 'product', name: 'Product Status', nameAr: 'حالة المنتج' },
  UomType: { code: 'product.uom_type', moduleKey: 'product', name: 'Unit of Measure Type', nameAr: 'نوع وحدة القياس' },
  AttributeInputType: { code: 'product.attribute_input_type', moduleKey: 'product', name: 'Attribute Input Type', nameAr: 'نوع إدخال الخاصية' },
  BarcodeType: { code: 'product.barcode_type', moduleKey: 'product', name: 'Barcode Type', nameAr: 'نوع الباركود' },
  PriceListType: { code: 'product.price_list_type', moduleKey: 'product', name: 'Price List Type', nameAr: 'نوع قائمة الأسعار' },
  BundleComponentType: { code: 'product.bundle_component_type', moduleKey: 'product', name: 'Bundle Component Type', nameAr: 'نوع مكون الحزمة' },
  TaxType: { code: 'finance.tax_type', moduleKey: 'finance', name: 'Tax Type', nameAr: 'نوع الضريبة' },
  CustomerType: { code: 'sales.customer_type', moduleKey: 'sales', name: 'Customer Type', nameAr: 'نوع العميل' },

  // inventory
  WarehouseType: { code: 'inventory.warehouse_type', moduleKey: 'inventory', name: 'Warehouse Type', nameAr: 'نوع المستودع' },
  LocationType: { code: 'inventory.location_type', moduleKey: 'inventory', name: 'Location Type', nameAr: 'نوع الموقع' },
  MovementType: { code: 'inventory.movement_type', moduleKey: 'inventory', name: 'Movement Type', nameAr: 'نوع الحركة' },
  SourceDocType: { code: 'inventory.source_doc_type', moduleKey: 'inventory', name: 'Source Document Type', nameAr: 'نوع المستند المصدر' },
  AdjustmentStatus: { code: 'inventory.adjustment_status', moduleKey: 'inventory', name: 'Adjustment Status', nameAr: 'حالة التسوية' },
  AdjustmentReason: { code: 'inventory.adjustment_reason', moduleKey: 'inventory', name: 'Adjustment Reason', nameAr: 'سبب التسوية' },
  StockCountStatus: { code: 'inventory.stock_count_status', moduleKey: 'inventory', name: 'Stock Count Status', nameAr: 'حالة الجرد' },
  TransferStatus: { code: 'inventory.transfer_status', moduleKey: 'inventory', name: 'Transfer Status', nameAr: 'حالة التحويل' },
  ReservationStatus: { code: 'inventory.reservation_status', moduleKey: 'inventory', name: 'Reservation Status', nameAr: 'حالة الحجز' },
  ReservationType: { code: 'inventory.reservation_type', moduleKey: 'inventory', name: 'Reservation Type', nameAr: 'نوع الحجز' },
  LotStatus: { code: 'inventory.lot_status', moduleKey: 'inventory', name: 'Lot Status', nameAr: 'حالة الدفعة' },
  SerialStatus: { code: 'inventory.serial_status', moduleKey: 'inventory', name: 'Serial Status', nameAr: 'حالة الرقم التسلسلي' },
  BomStatus: { code: 'inventory.bom_status', moduleKey: 'inventory', name: 'BOM Status', nameAr: 'حالة قائمة المكونات' },
  ProductionOrderStatus: { code: 'inventory.production_order_status', moduleKey: 'inventory', name: 'Production Order Status', nameAr: 'حالة أمر الإنتاج' },

  // purchasing
  RequisitionStatus: { code: 'purchase.requisition_status', moduleKey: 'purchase', name: 'Requisition Status', nameAr: 'حالة طلب الشراء' },
  PurchaseOrderStatus: { code: 'purchase.order_status', moduleKey: 'purchase', name: 'Purchase Order Status', nameAr: 'حالة أمر الشراء' },
  ReceiptStatus: { code: 'purchase.receipt_status', moduleKey: 'purchase', name: 'Goods Receipt Status', nameAr: 'حالة استلام البضاعة' },
  PurchaseReturnStatus: { code: 'purchase.return_status', moduleKey: 'purchase', name: 'Purchase Return Status', nameAr: 'حالة مرتجع الشراء' },

  // sales
  SalesOrderStatus: { code: 'sales.order_status', moduleKey: 'sales', name: 'Sales Order Status', nameAr: 'حالة أمر البيع' },
  InvoiceStatus: { code: 'sales.invoice_status', moduleKey: 'sales', name: 'Invoice Status', nameAr: 'حالة الفاتورة' },
  SalesReturnStatus: { code: 'sales.return_status', moduleKey: 'sales', name: 'Sales Return Status', nameAr: 'حالة مرتجع البيع' },
  SalesReturnReason: { code: 'sales.return_reason', moduleKey: 'sales', name: 'Sales Return Reason', nameAr: 'سبب مرتجع البيع' },
  NoteType: { code: 'finance.note_type', moduleKey: 'finance', name: 'Note Type', nameAr: 'نوع الإشعار' },
  NoteStatus: { code: 'finance.note_status', moduleKey: 'finance', name: 'Note Status', nameAr: 'حالة الإشعار' },
  PaymentMethod: { code: 'finance.payment_method', moduleKey: 'finance', name: 'Payment Method', nameAr: 'طريقة الدفع' },

  // POS
  PosSaleStatus: { code: 'pos.sale_status', moduleKey: 'pos', name: 'Sale Status', nameAr: 'حالة البيع' },
  PosSessionStatus: { code: 'pos.session_status', moduleKey: 'pos', name: 'Session Status', nameAr: 'حالة الجلسة' },
  PosOrderType: { code: 'pos.order_type', moduleKey: 'pos', name: 'Order Type', nameAr: 'نوع الطلب' },
  PosTenderKind: { code: 'pos.tender_kind', moduleKey: 'pos', name: 'Tender Kind', nameAr: 'نوع وسيلة السداد' },
  PosPaymentStatus: { code: 'pos.payment_status', moduleKey: 'pos', name: 'Payment Status', nameAr: 'حالة الدفع' },
  PosSaleKind: { code: 'pos.sale_kind', moduleKey: 'pos', name: 'Sale Kind', nameAr: 'نوع العملية' },
  PosSaleOrigin: { code: 'pos.sale_origin', moduleKey: 'pos', name: 'Sale Origin', nameAr: 'مصدر البيع' },
  PosRegisterStatus: { code: 'pos.register_status', moduleKey: 'pos', name: 'Register Status', nameAr: 'حالة الكاشير' },
  PosCashMovementKind: { code: 'pos.cash_movement_kind', moduleKey: 'pos', name: 'Cash Movement Kind', nameAr: 'نوع حركة النقدية' },
  PosDrawerCountType: { code: 'pos.drawer_count_type', moduleKey: 'pos', name: 'Drawer Count Type', nameAr: 'نوع عد الدرج' },
  PosReasonScope: { code: 'pos.reason_scope', moduleKey: 'pos', name: 'Reason Scope', nameAr: 'نطاق السبب' },
  PosOverrideKind: { code: 'pos.override_kind', moduleKey: 'pos', name: 'Override Kind', nameAr: 'نوع التجاوز' },
  PosOverrideMethod: { code: 'pos.override_method', moduleKey: 'pos', name: 'Override Method', nameAr: 'طريقة التجاوز' },
  PosChargeKind: { code: 'pos.charge_kind', moduleKey: 'pos', name: 'Charge Kind', nameAr: 'نوع الرسوم' },
  PosDiscountKind: { code: 'pos.discount_kind', moduleKey: 'pos', name: 'Discount Kind', nameAr: 'نوع الخصم' },
  PosShiftReportKind: { code: 'pos.shift_report_kind', moduleKey: 'pos', name: 'Shift Report Kind', nameAr: 'نوع تقرير الوردية' },
  PosLayawayStatus: { code: 'pos.layaway_status', moduleKey: 'pos', name: 'Layaway Status', nameAr: 'حالة الحجز بالتقسيط' },
  PosReceiptKind: { code: 'pos.receipt_kind', moduleKey: 'pos', name: 'Receipt Kind', nameAr: 'نوع الإيصال' },
  PosPaperWidth: { code: 'pos.paper_width', moduleKey: 'pos', name: 'Receipt Paper Width', nameAr: 'عرض ورق الإيصال' },
  PosRoundingMode: { code: 'pos.rounding_mode', moduleKey: 'pos', name: 'Rounding Mode', nameAr: 'طريقة التقريب' },
  PosTaxRoundingLevel: { code: 'pos.tax_rounding_level', moduleKey: 'pos', name: 'Tax Rounding Level', nameAr: 'مستوى تقريب الضريبة' },
  PosSyncKind: { code: 'pos.sync_kind', moduleKey: 'pos', name: 'Sync Kind', nameAr: 'نوع المزامنة' },
  PosSyncStatus: { code: 'pos.sync_status', moduleKey: 'pos', name: 'Sync Status', nameAr: 'حالة المزامنة' },
  PromoScope: { code: 'sales.promo_scope', moduleKey: 'sales', name: 'Promotion Scope', nameAr: 'نطاق العرض' },

  // CRM
  CrmLifecycleStatus: { code: 'crm.lifecycle_status', moduleKey: 'crm', name: 'Lifecycle Status', nameAr: 'حالة دورة الحياة' },
  CrmContactType: { code: 'party.contact_type', moduleKey: 'party', name: 'Contact Type', nameAr: 'نوع وسيلة الاتصال' },
  CrmAddressType: { code: 'address.type', moduleKey: 'address', name: 'Address Type', nameAr: 'نوع العنوان' },
  CrmRelationType: { code: 'party.relation_type', moduleKey: 'party', name: 'Relation Type', nameAr: 'نوع العلاقة' },
  ConsentChannel: { code: 'crm.consent_channel', moduleKey: 'crm', name: 'Consent Channel', nameAr: 'قناة الموافقة' },
  ConsentPurpose: { code: 'crm.consent_purpose', moduleKey: 'crm', name: 'Consent Purpose', nameAr: 'غرض الموافقة' },
  ConsentStatus: { code: 'crm.consent_status', moduleKey: 'crm', name: 'Consent Status', nameAr: 'حالة الموافقة' },
  CrmFieldType: { code: 'crm.field_type', moduleKey: 'crm', name: 'Custom Field Type', nameAr: 'نوع الحقل المخصص' },
  LoyaltyEntryType: { code: 'crm.loyalty_entry_type', moduleKey: 'crm', name: 'Loyalty Entry Type', nameAr: 'نوع حركة الولاء' },
  LoyaltyRuleType: { code: 'crm.loyalty_rule_type', moduleKey: 'crm', name: 'Loyalty Rule Type', nameAr: 'نوع قاعدة الولاء' },
  CrmWalletTxnKind: { code: 'crm.wallet_txn_kind', moduleKey: 'crm', name: 'Wallet Transaction Kind', nameAr: 'نوع حركة المحفظة' },

  // restaurant
  ResRestaurantStatus: { code: 'res.restaurant_status', moduleKey: 'restaurant', name: 'Restaurant Status', nameAr: 'حالة المطعم' },
  ResBranchStatus: { code: 'res.branch_status', moduleKey: 'restaurant', name: 'Branch Status', nameAr: 'حالة الفرع' },
  ResTableStatus: { code: 'res.table_status', moduleKey: 'restaurant', name: 'Table Status', nameAr: 'حالة الطاولة' },
  ResFloorStaffRole: { code: 'res.floor_staff_role', moduleKey: 'restaurant', name: 'Floor Staff Role', nameAr: 'دور موظف الصالة' },
  ResServiceKind: { code: 'res.service_kind', moduleKey: 'restaurant', name: 'Service Kind', nameAr: 'نوع الخدمة' },
  ResTaxAppliesTo: { code: 'res.tax_applies_to', moduleKey: 'restaurant', name: 'Tax Applies To', nameAr: 'تطبيق الضريبة على' },
  ResChargeType: { code: 'res.charge_type', moduleKey: 'restaurant', name: 'Charge Type', nameAr: 'نوع الرسوم' },
  ResReceiptTemplateType: { code: 'res.receipt_template_type', moduleKey: 'restaurant', name: 'Receipt Template Type', nameAr: 'نوع قالب الإيصال' },
  ResSequenceType: { code: 'res.sequence_type', moduleKey: 'restaurant', name: 'Sequence Type', nameAr: 'نوع التسلسل' },
  ResMenuType: { code: 'res.menu_type', moduleKey: 'restaurant', name: 'Menu Type', nameAr: 'نوع القائمة' },
  ResMenuVisibility: { code: 'res.menu_visibility', moduleKey: 'restaurant', name: 'Menu Visibility', nameAr: 'ظهور القائمة' },
  ResMenuItemStatus: { code: 'res.menu_item_status', moduleKey: 'restaurant', name: 'Menu Item Status', nameAr: 'حالة صنف القائمة' },
  ResPriceType: { code: 'res.price_type', moduleKey: 'restaurant', name: 'Price Type', nameAr: 'نوع السعر' },
  ResModifierSelectionType: { code: 'res.modifier_selection_type', moduleKey: 'restaurant', name: 'Modifier Selection', nameAr: 'اختيار الإضافات' },
  ResComboPricingType: { code: 'res.combo_pricing_type', moduleKey: 'restaurant', name: 'Combo Pricing Type', nameAr: 'تسعير الكومبو' },
  ResCrossSellType: { code: 'res.cross_sell_type', moduleKey: 'restaurant', name: 'Cross-Sell Type', nameAr: 'نوع البيع المتقاطع' },
  ResRecipeStatus: { code: 'res.recipe_status', moduleKey: 'restaurant', name: 'Recipe Status', nameAr: 'حالة الوصفة' },
  ResRecipeApprovalStatus: { code: 'res.recipe_approval_status', moduleKey: 'restaurant', name: 'Recipe Approval Status', nameAr: 'حالة اعتماد الوصفة' },
  ResOrderStatus: { code: 'res.order_status', moduleKey: 'restaurant', name: 'Order Status', nameAr: 'حالة الطلب' },
  ResOrderType: { code: 'res.order_type', moduleKey: 'restaurant', name: 'Order Type', nameAr: 'نوع الطلب' },
  ResOrderChannel: { code: 'res.order_channel', moduleKey: 'restaurant', name: 'Order Channel', nameAr: 'قناة الطلب' },
  ResOrderItemStatus: { code: 'res.order_item_status', moduleKey: 'restaurant', name: 'Order Item Status', nameAr: 'حالة صنف الطلب' },
  ResPaymentMethod: { code: 'res.payment_method', moduleKey: 'restaurant', name: 'Payment Method', nameAr: 'طريقة الدفع' },
  ResPaymentStatus: { code: 'res.payment_status', moduleKey: 'restaurant', name: 'Payment Status', nameAr: 'حالة الدفع' },
  ResOrderChargeKind: { code: 'res.charge_kind', moduleKey: 'restaurant', name: 'Order Charge Kind', nameAr: 'نوع رسوم الطلب' },
  ResReservationStatus: { code: 'res.reservation_status', moduleKey: 'restaurant', name: 'Reservation Status', nameAr: 'حالة الحجز' },
  ResReservationSource: { code: 'res.reservation_source', moduleKey: 'restaurant', name: 'Reservation Source', nameAr: 'مصدر الحجز' },
  ResWaitlistPriority: { code: 'res.waitlist_priority', moduleKey: 'restaurant', name: 'Waitlist Priority', nameAr: 'أولوية قائمة الانتظار' },
  ResWaitlistStatus: { code: 'res.waitlist_status', moduleKey: 'restaurant', name: 'Waitlist Status', nameAr: 'حالة قائمة الانتظار' },
  ResQrCampaignTarget: { code: 'res.qr_campaign_target', moduleKey: 'restaurant', name: 'QR Campaign Target', nameAr: 'هدف حملة QR' },
  ResDriverStatus: { code: 'res.driver_status', moduleKey: 'restaurant', name: 'Driver Status', nameAr: 'حالة السائق' },
  ResDeliveryStatus: { code: 'res.delivery_status', moduleKey: 'restaurant', name: 'Delivery Status', nameAr: 'حالة التوصيل' },
  ResPromotionKind: { code: 'res.promotion_kind', moduleKey: 'restaurant', name: 'Promotion Kind', nameAr: 'نوع العرض' },
  ResPromotionStatus: { code: 'res.promotion_status', moduleKey: 'restaurant', name: 'Promotion Status', nameAr: 'حالة العرض' },
  ResPromotionStacking: { code: 'res.promotion_stacking', moduleKey: 'restaurant', name: 'Promotion Stacking', nameAr: 'تراكم العروض' },
  ResGiftCardStatus: { code: 'res.gift_card_status', moduleKey: 'restaurant', name: 'Gift Card Status', nameAr: 'حالة بطاقة الهدايا' },
  ResGiftCardTxnKind: { code: 'res.gift_card_txn_kind', moduleKey: 'restaurant', name: 'Gift Card Transaction', nameAr: 'حركة بطاقة الهدايا' },
  ResEventKind: { code: 'res.event_kind', moduleKey: 'restaurant', name: 'Event Kind', nameAr: 'نوع المناسبة' },
  ResEventStatus: { code: 'res.event_status', moduleKey: 'restaurant', name: 'Event Status', nameAr: 'حالة المناسبة' },
  ResEventTaskStatus: { code: 'res.event_task_status', moduleKey: 'restaurant', name: 'Event Task Status', nameAr: 'حالة مهمة المناسبة' },
  ResEventPaymentKind: { code: 'res.event_payment_kind', moduleKey: 'restaurant', name: 'Event Payment Kind', nameAr: 'نوع دفعة المناسبة' },
  ResCateringKind: { code: 'res.catering_kind', moduleKey: 'restaurant', name: 'Catering Kind', nameAr: 'نوع التموين' },
  ResCateringStatus: { code: 'res.catering_status', moduleKey: 'restaurant', name: 'Catering Status', nameAr: 'حالة التموين' },

  // platform
  PlatUserStatus: { code: 'platform.user_status', moduleKey: 'platform', name: 'Platform User Status', nameAr: 'حالة مستخدم المنصة' },
  PlatDomainStatus: { code: 'platform.domain_status', moduleKey: 'platform', name: 'Domain Status', nameAr: 'حالة النطاق' },
  PlatModuleStatus: { code: 'platform.module_status', moduleKey: 'platform', name: 'Module Status', nameAr: 'حالة الوحدة' },
  PlatModuleTier: { code: 'platform.module_tier', moduleKey: 'platform', name: 'Module Tier', nameAr: 'فئة الوحدة' },
  PlatTenantModuleState: { code: 'platform.tenant_module_state', moduleKey: 'platform', name: 'Tenant Module State', nameAr: 'حالة وحدة المنشأة' },
  PlatSubscriptionEventType: { code: 'platform.subscription_event', moduleKey: 'platform', name: 'Subscription Event', nameAr: 'حدث الاشتراك' },
  PlatInvoiceStatus: { code: 'platform.invoice_status', moduleKey: 'platform', name: 'Platform Invoice Status', nameAr: 'حالة فاتورة المنصة' },
  PlatPaymentMethod: { code: 'platform.payment_method', moduleKey: 'platform', name: 'Platform Payment Method', nameAr: 'طريقة دفع المنصة' },
  PlatPaymentStatus: { code: 'platform.payment_status', moduleKey: 'platform', name: 'Platform Payment Status', nameAr: 'حالة دفع المنصة' },
  PlatSettingValueType: { code: 'platform.setting_value_type', moduleKey: 'platform', name: 'Setting Value Type', nameAr: 'نوع قيمة الإعداد' },
  PlatFlagScopeType: { code: 'platform.flag_scope', moduleKey: 'platform', name: 'Feature Flag Scope', nameAr: 'نطاق خاصية التفعيل' },
  PlatFlagEnvironment: { code: 'platform.flag_environment', moduleKey: 'platform', name: 'Feature Flag Environment', nameAr: 'بيئة خاصية التفعيل' },
  PlatTicketStatus: { code: 'platform.ticket_status', moduleKey: 'platform', name: 'Ticket Status', nameAr: 'حالة التذكرة' },
  PlatTicketPriority: { code: 'platform.ticket_priority', moduleKey: 'platform', name: 'Ticket Priority', nameAr: 'أولوية التذكرة' },
  PlatTicketType: { code: 'platform.ticket_type', moduleKey: 'platform', name: 'Ticket Type', nameAr: 'نوع التذكرة' },
  PlatMessageAuthorType: { code: 'platform.message_author', moduleKey: 'platform', name: 'Message Author', nameAr: 'كاتب الرسالة' },
  PlatKbArticleStatus: { code: 'platform.kb_article_status', moduleKey: 'platform', name: 'Article Status', nameAr: 'حالة المقالة' },
  PlatInquiryType: { code: 'platform.inquiry_type', moduleKey: 'platform', name: 'Inquiry Type', nameAr: 'نوع الاستفسار' },
  PlatInquiryStatus: { code: 'platform.inquiry_status', moduleKey: 'platform', name: 'Inquiry Status', nameAr: 'حالة الاستفسار' },
  PlatNotificationChannel: { code: 'system.notification_channel', moduleKey: 'system', name: 'Notification Channel', nameAr: 'قناة الإشعار' },
  PlatCampaignAudience: { code: 'platform.campaign_audience', moduleKey: 'platform', name: 'Campaign Audience', nameAr: 'جمهور الحملة' },
  PlatCampaignStatus: { code: 'platform.campaign_status', moduleKey: 'platform', name: 'Campaign Status', nameAr: 'حالة الحملة' },
  PlatDeliveryStatus: { code: 'platform.delivery_status', moduleKey: 'platform', name: 'Delivery Status', nameAr: 'حالة الإرسال' },
  PlatIpRuleType: { code: 'platform.ip_rule_type', moduleKey: 'platform', name: 'IP Rule Type', nameAr: 'نوع قاعدة IP' },
  PlatLoginEventType: { code: 'platform.login_event', moduleKey: 'platform', name: 'Login Event', nameAr: 'حدث تسجيل الدخول' },
  PlatSecuritySeverity: { code: 'platform.security_severity', moduleKey: 'platform', name: 'Security Severity', nameAr: 'خطورة الحدث الأمني' },
  PlatSecurityCategory: { code: 'platform.security_category', moduleKey: 'platform', name: 'Security Category', nameAr: 'فئة الحدث الأمني' },
}

// --- Arabic labels per member code ------------------------------------------
// Keyed by the bare member name. Members shared across enums (ACTIVE, DRAFT,
// CASH…) resolve once. Missing keys emit null on purpose.
const ARABIC_TERMS: Record<string, string> = {
  ACTIVE: 'نشط', INACTIVE: 'غير نشط', ARCHIVED: 'مؤرشف', DISABLED: 'معطل',
  SUSPENDED: 'موقوف', DRAFT: 'مسودة', PENDING: 'قيد الانتظار', APPROVED: 'معتمد',
  REJECTED: 'مرفوض', CANCELLED: 'ملغي', CANCELED: 'ملغي', CLOSED: 'مغلق',
  OPEN: 'مفتوح', COMPLETED: 'مكتمل', CONFIRMED: 'مؤكد', POSTED: 'مرحّل',
  EXPIRED: 'منتهي', REVOKED: 'ملغي الصلاحية', ACCEPTED: 'مقبول', FAILED: 'فشل',
  INVITED: 'مدعو', PAID: 'مدفوع', OVERDUE: 'متأخر', ISSUED: 'صادر',
  APPLIED: 'مطبق', VOID: 'ملغي', VOIDED: 'ملغي', REFUNDED: 'مسترد',
  RECEIVED: 'مستلم', SHIPPED: 'مشحون', DELIVERED: 'تم التوصيل', SENT: 'مُرسل',
  READ: 'مقروء', SUBMITTED: 'مقدّم', CONVERTED: 'محوّل', REQUESTED: 'مطلوب',
  RESERVED: 'محجوز', RELEASED: 'محرر', FULFILLED: 'منفذ', CREDITED: 'مقيد دائن',
  PLANNED: 'مخطط', IN_PROGRESS: 'قيد التنفيذ', ON_HOLD: 'معلق', PAUSED: 'موقوف مؤقتاً',
  ENDED: 'منتهي', SCHEDULED: 'مجدول', SENDING: 'جاري الإرسال', RESOLVED: 'تم الحل',
  ESCALATED: 'مصعّد', PUBLISHED: 'منشور', SPAM: 'مزعج', NEW: 'جديد',
  QUALIFIED: 'مؤهل', IN_REVIEW: 'قيد المراجعة', REVIEW: 'مراجعة', COUNTING: 'جاري العد',
  TRIALING: 'فترة تجريبية', PAST_DUE: 'متأخر السداد', MONTHLY: 'شهري', YEARLY: 'سنوي',

  CASH: 'نقدي', CARD: 'بطاقة', BANK_TRANSFER: 'تحويل بنكي', WALLET: 'محفظة',
  CREDIT: 'آجل', CHEQUE: 'شيك', GIFT_CARD: 'بطاقة هدايا', STORE_CREDIT: 'رصيد المتجر',
  LOYALTY: 'نقاط الولاء', LOYALTY_POINTS: 'نقاط الولاء', VOUCHER: 'قسيمة',
  ONLINE: 'إلكتروني', THIRD_PARTY: 'طرف ثالث', EXTERNAL: 'خارجي', MANUAL: 'يدوي',
  OTHER: 'أخرى', SYSTEM: 'النظام', API: 'واجهة برمجية', IMPORT: 'استيراد',

  DINE_IN: 'تناول بالمطعم', TAKEAWAY: 'طلب خارجي', PICKUP: 'استلام', DELIVERY: 'توصيل',
  DRIVE_THRU: 'خدمة السيارة', QR_ORDER: 'طلب QR', WEBSITE: 'الموقع', MOBILE_APP: 'التطبيق',
  PHONE: 'هاتف', COUNTER: 'الكاونتر', POS: 'نقطة البيع', QR: 'رمز QR', WALK_IN: 'حضور مباشر',

  EMAIL: 'بريد إلكتروني', SMS: 'رسالة نصية', PUSH: 'إشعار', WHATSAPP: 'واتساب',
  IN_APP: 'داخل التطبيق', WEBHOOK: 'ويب هوك', SOCIAL: 'وسائل التواصل',

  PERCENT: 'نسبة مئوية', FIXED: 'مبلغ ثابت', AMOUNT: 'مبلغ', BOGO: 'اشترِ وخذ',
  FREE_ITEM: 'صنف مجاني', BUNDLE: 'حزمة', HAPPY_HOUR: 'ساعة سعيدة', CASHBACK: 'استرداد نقدي',
  PROMOTION: 'عرض ترويجي', COUPON: 'كوبون', EMPLOYEE: 'موظف', MANAGER: 'مدير',

  DAMAGE: 'تلف', DAMAGED: 'تالف', DEFECTIVE: 'معيب', EXPIRY: 'انتهاء صلاحية',
  LOSS: 'فقد', LOST: 'مفقود', FOUND: 'موجود', CORRECTION: 'تصحيح',
  REVALUATION: 'إعادة تقييم', WRONG_ITEM: 'صنف خاطئ', NOT_AS_DESCRIBED: 'مخالف للوصف',
  CUSTOMER_CHANGED_MIND: 'تراجع العميل', WASTE: 'هدر', SCRAPPED: 'مُتلف',
  QUARANTINE: 'حجر', RECALLED: 'مسحوب', DEPLETED: 'مستنفد',

  SIMPLE: 'بسيط', VARIANT: 'متغير', KIT: 'مجموعة', SERVICE: 'خدمة', COMPOSITE: 'مركب',
  NONE: 'بدون', LOT: 'دفعة', SERIAL: 'رقم تسلسلي', LOT_SERIAL: 'دفعة ورقم تسلسلي',
  WEIGHTED_AVERAGE: 'المتوسط المرجح', FIFO: 'الوارد أولاً صادر أولاً', STANDARD: 'قياسي',
  COUNT: 'عدد', WEIGHT: 'وزن', VOLUME: 'حجم', LENGTH: 'طول', TIME: 'وقت',
  TEXT: 'نص', NUMBER: 'رقم', BOOLEAN: 'منطقي', DATE: 'تاريخ', SELECT: 'اختيار',
  MULTI_SELECT: 'اختيار متعدد', JSON: 'JSON', SECRET: 'سري',

  WAREHOUSE: 'مستودع', STORE: 'متجر', OUTLET: 'منفذ', VIRTUAL: 'افتراضي',
  TRANSIT: 'قيد النقل', IN_TRANSIT: 'قيد النقل', ZONE: 'منطقة', AISLE: 'ممر',
  RACK: 'رف', SHELF: 'رف علوي', BIN: 'صندوق', DOCK: 'رصيف', STAGING: 'تجهيز',

  RETAIL: 'تجزئة', WHOLESALE: 'جملة', B2B: 'شركات', PROSPECT: 'عميل محتمل',
  AT_RISK: 'معرض للفقد', BLOCKED: 'محظور', VIP: 'كبار الشخصيات', NORMAL: 'عادي',
  FAMILY: 'عائلة', EMERGENCY: 'طوارئ', COMPANY_CONTACT: 'جهة اتصال الشركة',
  REFERRER: 'مُحيل', BILLING: 'الفوترة', SHIPPING: 'الشحن',

  VAT: 'ضريبة القيمة المضافة', GST: 'ضريبة السلع والخدمات', SALES: 'ضريبة المبيعات',
  LOW: 'منخفض', MEDIUM: 'متوسط', HIGH: 'مرتفع', URGENT: 'عاجل', CRITICAL: 'حرج',
  INFO: 'معلومة', WARNING: 'تحذير',

  LIGHT: 'فاتح', DARK: 'داكن', EN: 'الإنجليزية', AR: 'العربية',
  ALL: 'الكل', PRODUCTION: 'الإنتاج', STAGING_ENV: 'التجريبي', DEVELOPMENT: 'التطوير',
  ALLOW: 'سماح', BLOCK: 'حظر', ENABLED: 'مفعل', TRIAL: 'تجريبي',
  PREMIUM: 'مميز', BETA: 'تجريبي', COMING_SOON: 'قريباً', DEPRECATED: 'متوقف',

  BREAKFAST: 'إفطار', LUNCH: 'غداء', DINNER: 'عشاء', SEASONAL: 'موسمي',
  LIMITED_TIME: 'لفترة محدودة', WEEKEND: 'نهاية الأسبوع', HOLIDAY: 'عطلة',
  CHANNEL: 'قناة', BASE: 'أساسي', SINGLE: 'اختيار واحد', MULTI: 'اختيار متعدد',
  PREPARING: 'قيد التحضير', COOKING: 'قيد الطهي', READY: 'جاهز', SERVED: 'تم التقديم',
  FIRED: 'أُرسل للمطبخ', SEATED: 'تم الجلوس', NO_SHOW: 'لم يحضر', WAITING: 'في الانتظار',
  NOTIFIED: 'تم الإشعار', LEFT: 'غادر', OFFLINE: 'غير متصل', AVAILABLE: 'متاح',
  ON_DELIVERY: 'في التوصيل', ASSIGNED: 'مُسند', PICKED_UP: 'تم الاستلام', EN_ROUTE: 'في الطريق',
  OCCUPIED: 'مشغول', SERVICE_CHARGE: 'رسوم خدمة', DELIVERY_FEE: 'رسوم توصيل',
  PACKAGING: 'تغليف', TIP: 'إكرامية', ROUNDING: 'تقريب',
  BIRTHDAY: 'عيد ميلاد', CORPORATE: 'شركات', WEDDING: 'زفاف', GRADUATION: 'تخرج',
  PRIVATE: 'خاص', ANNIVERSARY: 'ذكرى سنوية', TABLE: 'طاولة', MENU: 'قائمة',
  CAMPAIGN: 'حملة', RECEIPT: 'إيصال', INVOICE: 'فاتورة', KITCHEN_TICKET: 'تذكرة المطبخ',
  ORDER: 'طلب', LINE: 'سطر', TODO: 'للتنفيذ', DOING: 'جاري', DONE: 'منجز',
  DEPOSIT: 'عربون', INSTALLMENT: 'قسط', FINAL: 'نهائي', REFUND: 'استرداد',
  ISSUE: 'إصدار', RELOAD: 'شحن', REDEEM: 'استبدال', ADJUST: 'تعديل',
  FROZEN: 'مجمد', EARN: 'اكتساب', BONUS: 'مكافأة', REVERSAL: 'عكس القيد',
  ADJUSTMENT: 'تسوية', DEBIT: 'مدين', STACKABLE: 'قابل للتجميع', EXCLUSIVE: 'حصري',
  CROSS_SELL: 'بيع متقاطع', UPSELL: 'بيع أعلى', RECOMMENDED: 'موصى به', RELATED: 'ذو صلة',
  VISIBLE: 'ظاهر', HIDDEN: 'مخفي', STAFF_ONLY: 'للموظفين فقط', OUT_OF_STOCK: 'غير متوفر',
  DISCOUNTED: 'مخفّض', COMPONENT_SUM: 'مجموع المكونات', FLOOR_MANAGER: 'مدير الصالة',
  WAITER: 'نادل', MARKETING: 'تسويق', TRANSACTIONAL: 'معاملات', SURVEY: 'استبيان',
  GRANTED: 'ممنوح', DENIED: 'مرفوض', WITHDRAWN: 'مسحوب',

  SALE: 'بيع', RETURN: 'مرتجع', EXCHANGE: 'استبدال', LAYAWAY: 'حجز بالتقسيط',
  QUOTE: 'عرض سعر', PARKED: 'معلق', RECONCILED: 'مطابق', OPENING: 'افتتاحي',
  MID_SHIFT: 'منتصف الوردية', CLOSING: 'ختامي', BLIND: 'أعمى', DEFAULTED: 'متعثر',
  OPENING_FLOAT: 'عهدة افتتاحية', CASH_IN: 'إيداع نقدي', CASH_OUT: 'سحب نقدي',
  SAFE_DROP: 'إيداع بالخزنة', PAID_OUT: 'صرف نقدي', PETTY_CASH: 'نثرية',
  BANK_DEPOSIT: 'إيداع بنكي', CLOSING_COUNT: 'العد الختامي', NO_SALE: 'فتح الدرج',
  TAX_EXEMPT: 'معفى من الضريبة', PRICE: 'سعر', DISCOUNT: 'خصم', VOID_LINE: 'إلغاء سطر',
  VOID_SALE: 'إلغاء عملية', PRICE_OVERRIDE: 'تجاوز السعر', PIN: 'رمز سري',
  SUPERVISOR_LOGIN: 'دخول مشرف', WORKFLOW: 'مسار اعتماد', X_REPORT: 'تقرير X',
  Z_REPORT: 'تقرير Z', AMENDMENT: 'تعديل', GIFT_RECEIPT: 'إيصال هدية',
  MM58: '58 مم', MM80: '80 مم', A4: 'A4', HALF_UP: 'تقريب لأعلى عند النصف',
  HALF_EVEN: 'تقريب مصرفي', UP: 'لأعلى', DOWN: 'لأسفل', DOCUMENT: 'مستند',
  DUPLICATE: 'مكرر', VARIANCE: 'فرق', CAPTURED: 'محصّل', RETIRED: 'مسحوب من الخدمة',
  OFFLINE_REPLAY: 'إعادة إرسال دون اتصال',

  SCREEN: 'شاشة', ACTION: 'إجراء', DATA: 'بيانات', ADMIN: 'إدارة',
  SIGN_IN: 'تسجيل دخول', SIGN_OUT: 'تسجيل خروج', PASSWORD_RESET: 'إعادة تعيين كلمة المرور',
  FORCED_LOGOUT: 'خروج إجباري', AUTH: 'المصادقة', ACCESS: 'الوصول', CONFIG: 'الإعدادات',
  THREAT: 'تهديد', QUESTION: 'استفسار', INCIDENT: 'حادثة', PROBLEM: 'مشكلة',
  FEATURE_REQUEST: 'طلب ميزة', DEMO: 'عرض توضيحي', SUPPORT: 'دعم',
  PARTNERSHIP: 'شراكة', CONTACT: 'تواصل', RESELLER: 'موزع', CONSULTATION: 'استشارة',
  CUSTOMER: 'العميل', PLATFORM: 'المنصة', PENDING_CUSTOMER: 'بانتظار العميل',
  VERIFIED: 'موثق', CREATED: 'أُنشئ', RENEWED: 'مجدد', UPGRADED: 'مُرقّى',
  DOWNGRADED: 'مخفّض', RESUMED: 'مستأنف', EXTENDED: 'ممدد', TRIAL_STARTED: 'بدأت التجربة',
  TRIAL_ENDED: 'انتهت التجربة', STATUS_CHANGED: 'تغيرت الحالة', PLAN: 'الباقة',
  COUNTRY: 'الدولة', TENANT: 'المنشأة', ALL_TENANTS: 'كل المنشآت',
  TENANT_LIST: 'قائمة منشآت', PLATFORM_USERS: 'مستخدمو المنصة',

  // partial states
  PARTIALLY_PAID: 'مدفوع جزئياً', PARTIALLY_RECEIVED: 'مستلم جزئياً',
  PARTIALLY_FULFILLED: 'منفذ جزئياً', PARTIALLY_REFUNDED: 'مسترد جزئياً',
  PARTIALLY_COMPLETED: 'مكتمل جزئياً', PENDING_APPROVAL: 'بانتظار الاعتماد',
  BACKORDERED: 'طلب مؤجل', INVOICED: 'تمت الفوترة', QUOTED: 'تم التسعير',
  QUALITY_CHECK: 'فحص الجودة', PUT_AWAY: 'التخزين', PREPPING: 'قيد التجهيز',
  DISPATCHED: 'تم الإرسال', RETURNED: 'مرتجع', SOLD: 'مباع',
  IN_STOCK: 'في المخزون', IN_REPAIR: 'قيد الإصلاح', EXPIRE: 'انتهاء',

  // document types
  PURCHASE_REQUISITION: 'طلب شراء', RFQ: 'طلب عروض أسعار',
  SUPPLIER_QUOTATION: 'عرض سعر مورد', PURCHASE_ORDER: 'أمر شراء',
  GOODS_RECEIPT: 'إذن استلام', SUPPLIER_INVOICE: 'فاتورة مورد',
  SUPPLIER_PAYMENT: 'دفعة مورد', LANDED_COST: 'التكلفة المستوردة',
  PURCHASE_RETURN: 'مرتجع مشتريات', DEBIT_NOTE: 'إشعار مدين',
  CREDIT_NOTE: 'إشعار دائن', SALES_ORDER: 'أمر بيع', SALES_INVOICE: 'فاتورة بيع',
  POS_SALE: 'بيع نقطة البيع', SALES_RETURN: 'مرتجع مبيعات',
  STOCK_TRANSFER: 'تحويل مخزني', STOCK_ADJUSTMENT: 'تسوية مخزنية',
  STOCK_COUNT: 'جرد', PRODUCTION_ORDER: 'أمر إنتاج', JOURNAL_ENTRY: 'قيد يومية',
  AR_RECEIPT: 'سند قبض', PAYMENT_RUN: 'دفعة سداد', CASH_TRANSACTION: 'حركة نقدية',
  FUNDS_TRANSFER: 'تحويل أموال', DEPRECIATION_RUN: 'تشغيل الإهلاك',
  FX_REVALUATION: 'إعادة تقييم العملة', TAX_RETURN: 'إقرار ضريبي',
  OPENING_BALANCE: 'رصيد افتتاحي', ALLOCATION_RUN: 'تشغيل التوزيع',
  ASSET: 'أصل', ASSET_DISPOSAL: 'استبعاد أصل', DUNNING_RUN: 'تشغيل المطالبات',
  BUDGET_TRANSFER: 'تحويل موازنة', TRANSFER: 'تحويل', PURCHASE: 'شراء',
  RESTAURANT: 'مطعم', RESTAURANT_ORDER: 'طلب مطعم',

  // HR document types
  HR_EMPLOYEE: 'موظف', HR_JOB_OPENING: 'شاغر وظيفي', HR_CANDIDATE: 'مرشح',
  HR_JOB_OFFER: 'عرض عمل', HR_LEAVE_REQUEST: 'طلب إجازة',
  HR_OVERTIME_REQUEST: 'طلب عمل إضافي', HR_TIMESHEET: 'سجل الدوام',
  HR_PAYROLL_RUN: 'تشغيل الرواتب', HR_LOAN: 'سلفة', HR_SALARY_ADVANCE: 'سلفة راتب',
  HR_PERFORMANCE_REVIEW: 'تقييم الأداء', HR_TRAVEL_REQUEST: 'طلب سفر',
  HR_EXPENSE_CLAIM: 'مطالبة مصروفات',

  // school document types
  SCHOOL_INQUIRY: 'استفسار مدرسي', SCHOOL_APPLICATION: 'طلب التحاق',
  SCHOOL_STUDENT: 'طالب', SCHOOL_INVOICE: 'فاتورة مدرسية',
  SCHOOL_PAYMENT: 'دفعة مدرسية', SCHOOL_REFUND: 'استرداد مدرسي',
  SCHOOL_REPORT_CARD: 'شهادة درجات', SCHOOL_STOCK_ISSUE: 'صرف مخزني مدرسي',
  SCHOOL_LIBRARY_ISSUE: 'إعارة مكتبة', SCHOOL_HEALTH_NOTE: 'ملاحظة صحية',
  SCHOOL_DISCIPLINE: 'مخالفة سلوكية', SCHOOL_LEAVE_REQUEST: 'طلب استئذان',
  SCHOOL_CONTRACT: 'عقد مدرسي', SCHOOL_TICKET: 'تذكرة مدرسية',
  SCHOOL_ANNOUNCEMENT: 'إعلان مدرسي',

  // POS document types
  POS_SHIFT_REPORT: 'تقرير وردية', POS_QUOTE: 'عرض سعر نقطة بيع',
  POS_LAYAWAY: 'حجز بالتقسيط', POS_CASH_MOVEMENT: 'حركة نقدية بنقطة البيع',
  SHIFT_REPORT: 'تقرير وردية', SESSION_CLOSE: 'إغلاق جلسة',
  CASH_MOVEMENT: 'حركة نقدية', REFUND_NO_RECEIPT: 'استرداد بدون إيصال',
  NEGATIVE_STOCK: 'مخزون سالب', MANUAL_ITEM: 'صنف يدوي',
  OFFLINE_VARIANCE: 'فرق العمل دون اتصال',

  // inventory movements
  PURCHASE_RECEIPT: 'استلام مشتريات', TRANSFER_OUT: 'تحويل صادر',
  TRANSFER_IN: 'تحويل وارد', ADJUSTMENT_INC: 'تسوية بالزيادة',
  ADJUSTMENT_DEC: 'تسوية بالنقص', PRODUCTION_OUTPUT: 'ناتج إنتاج',
  PRODUCTION_CONSUMPTION: 'استهلاك إنتاج', CYCLE_COUNT_INC: 'جرد دوري بالزيادة',
  CYCLE_COUNT_DEC: 'جرد دوري بالنقص', RESERVATION: 'حجز',
  RESERVATION_RELEASE: 'تحرير حجز', RESERVATION_CONVERSION: 'تحويل حجز',
  LANDED_COST_ADJUSTMENT: 'تسوية التكلفة المستوردة',

  // misc
  KIT_STATIC: 'مجموعة ثابتة', BUNDLE_PRICED: 'حزمة مسعّرة',
  CATEGORY_BONUS: 'مكافأة فئة', PRODUCT_BONUS: 'مكافأة منتج',
  INQUIRY: 'استفسار', OUTSIDE: 'خارجي',
}

// --- schema parsing ----------------------------------------------------------

interface ParsedEnum {
  name: string
  members: Array<string>
}

function parseEnums(source: string): Array<ParsedEnum> {
  const pattern = /^enum\s+(\w+)\s*\{([\s\S]*?)^\}/gm
  const parsed: Array<ParsedEnum> = []
  let match = pattern.exec(source)

  while (match) {
    const members = match[2]
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line !== '' && !line.startsWith('//') && !line.startsWith('@@'))
      .map((line) => line.split(/\s+/)[0])
    parsed.push({ name: match[1], members })
    match = pattern.exec(source)
  }

  return parsed
}

// PARTIALLY_RECEIVED -> "Partially Received". Also the runtime fallback for an
// enum member with no label row, so the two must stay identical.
function humanize(member: string): string {
  return member
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

// --- emit --------------------------------------------------------------------

const enums = parseEnums(readFileSync(SCHEMA, 'utf8'))
const known = new Set(Object.keys(ENUM_TYPE_MAP))
const unmapped = enums.filter((entry) => !known.has(entry.name)).map((entry) => entry.name)
const missing = [...known].filter((name) => !enums.some((entry) => entry.name === name))

if (missing.length > 0) {
  throw new Error(`ENUM_TYPE_MAP references enums that no longer exist: ${missing.join(', ')}`)
}

const mapped = enums.filter((entry) => known.has(entry.name))
const untranslated: Array<string> = []

const typeLines = mapped.map((entry) => {
  const spec = ENUM_TYPE_MAP[entry.name]
  const nameAr = spec.nameAr ? JSON.stringify(spec.nameAr) : 'null'
  return `  { code: ${JSON.stringify(spec.code)}, moduleKey: ${JSON.stringify(spec.moduleKey)}, name: ${JSON.stringify(spec.name)}, nameAr: ${nameAr}, sourceRef: ${JSON.stringify(entry.name)} },`
})

const mirrorLines = mapped.flatMap((entry) => {
  const rows = entry.members.map((member, index) => {
    const labelAr = ARABIC_TERMS[member]
    if (!labelAr) untranslated.push(`${entry.name}.${member}`)
    return `    ${JSON.stringify(member)}: { label: ${JSON.stringify(humanize(member))}, labelAr: ${labelAr ? JSON.stringify(labelAr) : 'null'}, sortOrder: ${index} },`
  })
  return [`  ${JSON.stringify(entry.name)}: {`, ...rows, '  },']
})

const memberCount = mapped.reduce((total, entry) => total + entry.members.length, 0)

const output = `// GENERATED by scripts/generate-enum-mirrors.ts — do not edit by hand.
// Re-run \`pnpm tsx scripts/generate-enum-mirrors.ts\` after changing a Prisma
// enum; curation (type codes, Arabic labels) lives in that script.
//
// These are the LOCKED lookup types: the enum owns its membership, this file
// owns the labels. A tenant may translate, rename, recolour, reorder and hide
// members — it may not add or remove them, because the database column would
// reject the value.
//
// ${mapped.length} enums · ${memberCount} members.

export interface EnumLookupTypeDefinition {
  code: string
  moduleKey: string
  name: string
  nameAr: string | null
  sourceRef: string
}

export interface EnumLabelDefinition {
  label: string
  labelAr: string | null
  sortOrder: number
}

// String tuple only — the object array below is annotated, not \`as const\`, so a
// 153-element literal type never enters the typecheck program.
export const ENUM_LOOKUP_TYPE_CODES = [
${mapped.map((entry) => `  ${JSON.stringify(ENUM_TYPE_MAP[entry.name].code)},`).join('\n')}
] as const

export type EnumLookupTypeCode = (typeof ENUM_LOOKUP_TYPE_CODES)[number]

export const ENUM_LOOKUP_TYPES: ReadonlyArray<EnumLookupTypeDefinition> = [
${typeLines.join('\n')}
]

// Keyed by Prisma enum name, then by enum member.
export const ENUM_LABEL_MIRRORS: Record<string, Record<string, EnumLabelDefinition>> = {
${mirrorLines.join('\n')}
}

// Runtime fallback for a stored value with no label row (an enum member added
// after the last seed). Must match scripts/generate-enum-mirrors.ts \`humanize\`.
export function humanizeCode(code: string): string {
  return code
    .toLowerCase()
    .split(/[_\\s-]+/)
    .filter((word) => word !== '')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}
`

writeFileSync(TARGET, output, 'utf8')

process.stdout.write(
  `lookup-enum-mirrors.ts  ${mapped.length} enums · ${memberCount} members\n` +
    `  unmapped enums (not exposed as lookup types): ${unmapped.length}${unmapped.length ? ` — ${unmapped.join(', ')}` : ''}\n` +
    `  members without an Arabic label: ${untranslated.length}\n`,
)

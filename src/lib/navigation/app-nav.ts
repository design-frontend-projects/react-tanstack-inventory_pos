import type { LucideIcon } from 'lucide-react'
import {
  ArrowLeftRight,
  Award,
  BadgePercent,
  Banknote,
  Clock,
  Monitor,
  ChartBar,
  Settings,
  PartyPopper,
  UtensilsCrossed,
  BellRing,
  Bike,
  BookOpenCheck,
  BookUser,
  Boxes,
  Building2,
  CalendarClock,
  CalendarRange,
  Coins,
  FileText,
  FolderKanban,
  GitCompareArrows,
  HandCoins,
  Inbox,
  PiggyBank,
  Percent,
  Repeat,
  ScrollText,
  Settings2,
  TrendingDown,
  Wallet,
  TrendingUp,
  ClipboardCheck,
  FolderTree,
  Gift,
  ChartSpline,
  ChefHat,
  ConciergeBell,
  ClipboardList,
  BadgeCheck,
  Landmark,
  Layers,
  Network,
  PackageCheck,
  ShoppingCart,
  SlidersHorizontal,
  Truck,
  HeartHandshake,
  LayoutDashboard,
  ListOrdered,
  MapPinned,
  PackageSearch,
  PlugZap,
  QrCode,
  ReceiptText,
  RotateCcw,
  Ruler,
  ShieldCheck,
  Tags,
  ShoppingBag,
  ShoppingBasket,
  UsersRound,
  BookOpen,
  Bus,
  CalendarCheck,
  CalendarDays,
  ClipboardPen,
  DoorOpen,
  FileBarChart,
  FileQuestion,
  Files,
  GraduationCap,
  LayoutGrid,
  Library,
  LifeBuoy,
  Megaphone,
  MessagesSquare,
  NotebookPen,
  Presentation,
  School,
  Send,
  ShieldAlert,
  SquareStack,
  Stethoscope,
  Undo2,
  UserPlus,
  Users,
} from 'lucide-react'

export type AppNavRouteTo =
  | '/dashboard'
  | '/inventory'
  | '/inventory/catalog'
  | '/inventory/pricing'
  | '/inventory/categories'
  | '/inventory/brands'
  | '/inventory/units'
  | '/inventory/locations'
  | '/inventory/stock'
  | '/inventory/movements'
  | '/inventory/reservations'
  | '/inventory/adjustments'
  | '/inventory/transfers'
  | '/inventory/counts'
  | '/inventory/reports'
  | '/inventory/settings'
  | '/outlets'
  | '/purchase'
  | '/purchase/requisitions'
  | '/purchase/orders'
  | '/purchase/receipts'
  | '/purchase/returns'
  | '/purchase/suppliers'
  | '/purchase/rfqs'
  | '/purchase/quotations'
  | '/purchase/approvals'
  | '/purchase/invoices'
  | '/purchase/payments'
  | '/restaurant/dashboard'
  | '/restaurant/terminal'
  | '/restaurant/kitchen'
  | '/restaurant/menu'
  | '/restaurant/tables'
  | '/restaurant/orders'
  | '/restaurant/floor-plan'
  | '/restaurant/reports'
  | '/restaurant/analytics'
  | '/restaurant/reservations'
  | '/restaurant/waitlist'
  | '/restaurant/takeaway'
  | '/restaurant/delivery'
  | '/restaurant/qr'
  | '/restaurant/promotions'
  | '/restaurant/gift-cards'
  | '/restaurant/events'
  | '/restaurant/catering'
  | '/pos'
  | '/sell'
  | '/pos/sessions'
  | '/pos/registers'
  | '/pos/shift-reports'
  | '/pos/reports'
  | '/pos/promotions'
  | '/pos/gift-cards'
  | '/pos/settings'
  | '/pos/orders'
  | '/pos/returns'
  | '/crm/dashboard'
  | '/crm/customers'
  | '/crm/loyalty'
  | '/crm/segments'
  | '/crm/analytics'
  | '/finance/dashboard'
  | '/finance/accounts'
  | '/finance/journal-types'
  | '/finance/journals'
  | '/finance/posting-queue'
  | '/finance/recurring-journals'
  | '/finance/receivables/customers'
  | '/finance/receivables/ledger'
  | '/finance/receivables/payments'
  | '/finance/receivables/credit-notes'
  | '/finance/receivables/statements'
  | '/finance/payables/vendors'
  | '/finance/payables/ledger'
  | '/finance/payables/payments'
  | '/finance/payables/debit-notes'
  | '/finance/cash/accounts'
  | '/finance/cash/transactions'
  | '/finance/cash/sessions'
  | '/finance/cash/petty-cash'
  | '/finance/banking/accounts'
  | '/finance/banking/transactions'
  | '/finance/banking/reconciliation'
  | '/finance/banking/cheques'
  | '/finance/cost/cost-centers'
  | '/finance/cost/departments'
  | '/finance/cost/projects'
  | '/finance/budgets/plans'
  | '/finance/budgets/monitoring'
  | '/finance/assets/categories'
  | '/finance/assets/register'
  | '/finance/assets/depreciation'
  | '/finance/fiscal'
  | '/finance/closing'
  | '/finance/settings'
  | '/finance/settings/tax'
  | '/finance/reports'
  | '/hr'
  | '/hr/organization'
  | '/hr/departments'
  | '/hr/positions'
  | '/hr/job-grades'
  | '/hr/cost-centers'
  | '/hr/employees'
  | '/hr/recruitment'
  | '/hr/onboarding'
  | '/hr/attendance'
  | '/hr/leave'
  | '/hr/payroll'
  | '/hr/performance'
  | '/hr/training'
  | '/hr/career'
  | '/hr/workforce'
  | '/hr/budgeting'
  | '/hr/self-service'
  | '/hr/assets'
  | '/hr/expenses'
  | '/hr/analytics'
  | '/profile'
  | '/settings/security'
  | '/settings/roles'
  | '/settings/modules'
  | '/settings/access'
  | '/settings/users'
  | '/settings/notifications'
  | '/settings/integrations'
  | '/settings/organization'
  | '/settings/lookups'
  | '/settings/geography'

  | '/school'
  | '/school/setup'
  | '/school/setup/campuses'
  | '/school/setup/academic-years'
  | '/school/setup/terms'
  | '/school/setup/grade-levels'
  | '/school/setup/classes'
  | '/school/setup/sections'
  | '/school/setup/subjects'
  | '/school/setup/rooms'
  | '/school/setup/calendar'
  | '/school/setup/grading'
  | '/school/setup/promotion-rules'
  | '/school/admissions'
  | '/school/admissions/inquiries'
  | '/school/admissions/applications'
  | '/school/admissions/documents'
  | '/school/admissions/scheduling'
  | '/school/admissions/review'
  | '/school/admissions/enrolled'
  | '/school/students'
  | '/school/students/guardians'
  | '/school/students/transfers'
  | '/school/students/documents'
  | '/school/attendance'
  | '/school/attendance/staff'
  | '/school/attendance/exceptions'
  | '/school/attendance/analytics'
  | '/school/academics/timetable'
  | '/school/academics/teacher-timetable'
  | '/school/academics/room-timetable'
  | '/school/academics/substitutions'
  | '/school/academics/assessments'
  | '/school/exams'
  | '/school/exams/grade-entry'
  | '/school/exams/report-cards'
  | '/school/exams/results'
  | '/school/exams/promotion'
  | '/school/finance'
  | '/school/finance/fee-structures'
  | '/school/finance/invoices'
  | '/school/finance/payments'
  | '/school/finance/scholarships'
  | '/school/finance/discounts'
  | '/school/finance/refunds'
  | '/school/finance/reports'
  | '/school/hr'
  | '/school/hr/assignments'
  | '/school/hr/contracts'
  | '/school/hr/leave'
  | '/school/hr/payroll'
  | '/school/inventory'
  | '/school/inventory/usage'
  | '/school/inventory/assets'
  | '/school/inventory/requests'
  | '/school/crm'
  | '/school/crm/announcements'
  | '/school/crm/campaigns'
  | '/school/crm/templates'
  | '/school/crm/tickets'
  | '/school/crm/automation'
  | '/school/transport'
  | '/school/transport/buses'
  | '/school/transport/assignments'
  | '/school/library'
  | '/school/library/issues'
  | '/school/health'
  | '/school/discipline'
  | '/school/reports'
  | '/school/reports/admissions'
  | '/school/reports/academics'
  | '/school/reports/operations'
  | '/school/settings'
  | '/school/onboarding'
  | '/school/students/$studentId'
  | '/school/admissions/applications/$applicationId'

export type AppNavSectionId =
  | 'overview'
  | 'inventory'
  | 'purchasing'
  | 'restaurant'
  | 'pos'
  | 'crm'
  | 'finance'
  | 'hr'
  | 'systemAdmin'
  | 'school'
  | 'schoolAdmissions'
  | 'schoolStudents'
  | 'schoolAttendance'
  | 'schoolAcademics'
  | 'schoolExams'
  | 'schoolFinance'
  | 'schoolHr'
  | 'schoolInventory'
  | 'schoolCrm'
  | 'schoolServices'
  | 'schoolReports'

export type AppCommandGroup = 'navigation' | 'pages' | 'workspaces'

export type AppNavItem = {
  id: string
  sectionId: AppNavSectionId
  to: AppNavRouteTo
  icon: LucideIcon
  titleKey: string
  fallbackTitle: string
  keywords: string[]
  permissions?: string[]
}

export type AppNavSection = {
  id: AppNavSectionId
  icon: LucideIcon
  titleKey: string
  fallbackTitle: string
  rootTo: AppNavRouteTo
  keywords: string[]
  permissions?: string[]
  items: AppNavItem[]
}

export type AppCommandEntry = {
  id: string
  group: AppCommandGroup
  icon: LucideIcon
  title: string
  description?: string
  keywords: string[]
  to?: AppNavRouteTo
  tenantId?: string
  current?: boolean
  permissions?: string[]
}

export const dashboardNavItem: AppNavItem = {
  id: 'dashboard',
  sectionId: 'overview',
  to: '/dashboard',
  icon: LayoutDashboard,
  titleKey: 'nav.dashboard',
  fallbackTitle: 'Dashboard',
  keywords: ['dashboard', 'overview', 'control room', 'briefing'],
  permissions: ['dashboard.view', 'res.dashboard.view'],
}

export const appNavSections: AppNavSection[] = [
  {
    id: 'inventory',
    icon: Boxes,
    titleKey: 'nav.inventory',
    fallbackTitle: 'Inventory',
    rootTo: '/inventory',
    keywords: ['inventory', 'stock', 'catalog', 'supply', 'outlets'],
    permissions: ['inventory.view_stock', 'product.view', 'warehouse.view'],
    items: [
      {
        id: 'inventory-overview',
        sectionId: 'inventory',
        to: '/inventory',
        icon: PackageSearch,
        titleKey: 'nav.inventoryOverview',
        fallbackTitle: 'Overview',
        keywords: ['inventory overview', 'coverage', 'reorder', 'stock'],
        permissions: ['inventory.view_stock'],
      },
      {
        id: 'inventory-catalog',
        sectionId: 'inventory',
        to: '/inventory/catalog',
        icon: ClipboardList,
        titleKey: 'nav.inventoryCatalog',
        fallbackTitle: 'Catalog',
        keywords: ['catalog', 'products', 'assortment', 'sku'],
        permissions: ['product.view'],
      },
      {
        id: 'inventory-pricing',
        sectionId: 'inventory',
        to: '/inventory/pricing',
        icon: BadgePercent,
        titleKey: 'nav.inventoryPricing',
        fallbackTitle: 'Product Pricing',
        keywords: ['pricing', 'price lists', 'tiers', 'currency'],
        permissions: ['product.view', 'product.manage_pricing'],
      },
      {
        id: 'inventory-categories',
        sectionId: 'inventory',
        to: '/inventory/categories',
        icon: FolderTree,
        titleKey: 'nav.inventoryCategories',
        fallbackTitle: 'Categories',
        keywords: ['categories', 'hierarchy', 'tree', 'classification'],
        permissions: ['product.view'],
      },
      {
        id: 'inventory-brands',
        sectionId: 'inventory',
        to: '/inventory/brands',
        icon: Tags,
        titleKey: 'nav.inventoryBrands',
        fallbackTitle: 'Brands',
        keywords: ['brands', 'manufacturers', 'labels'],
        permissions: ['product.view'],
      },
      {
        id: 'inventory-units',
        sectionId: 'inventory',
        to: '/inventory/units',
        icon: Ruler,
        titleKey: 'nav.inventoryUnits',
        fallbackTitle: 'Units',
        keywords: ['units', 'uom', 'measure', 'conversions'],
        permissions: ['product.view'],
      },
      {
        id: 'inventory-outlets',
        sectionId: 'inventory',
        to: '/outlets',
        icon: MapPinned,
        titleKey: 'nav.inventoryOutlets',
        fallbackTitle: 'Outlets',
        keywords: ['outlets', 'stores', 'locations', 'coverage'],
        permissions: ['warehouse.view'],
      },
      {
        id: 'inventory-locations',
        sectionId: 'inventory',
        to: '/inventory/locations',
        icon: MapPinned,
        titleKey: 'nav.inventoryLocations',
        fallbackTitle: 'Warehouse Locations',
        keywords: ['locations', 'zones', 'racks', 'shelves', 'bins'],
        permissions: ['warehouse.view'],
      },
      {
        id: 'inventory-stock',
        sectionId: 'inventory',
        to: '/inventory/stock',
        icon: ReceiptText,
        titleKey: 'nav.inventoryStock',
        fallbackTitle: 'Stock Ledger',
        keywords: ['stock ledger', 'movements', 'thresholds', 'balance'],
        permissions: ['inventory.view_stock', 'inventory.view_movements'],
      },
      {
        id: 'inventory-movements',
        sectionId: 'inventory',
        to: '/inventory/movements',
        icon: ArrowLeftRight,
        titleKey: 'nav.inventoryMovements',
        fallbackTitle: 'Movements',
        keywords: ['movements', 'ledger', 'audit', 'transactions', 'history'],
        permissions: ['inventory.view_movements'],
      },
      {
        id: 'inventory-reservations',
        sectionId: 'inventory',
        to: '/inventory/reservations',
        icon: PackageCheck,
        titleKey: 'nav.inventoryReservations',
        fallbackTitle: 'Stock Reservations',
        keywords: ['reservations', 'holds', 'allocation', 'reserved'],
        permissions: ['inventory.view_stock'],
      },
      {
        id: 'inventory-adjustments',
        sectionId: 'inventory',
        to: '/inventory/adjustments',
        icon: SlidersHorizontal,
        titleKey: 'nav.inventoryAdjustments',
        fallbackTitle: 'Adjustments',
        keywords: ['adjustments', 'damage', 'expiry', 'write off', 'shrinkage'],
        permissions: ['adjustment.view'],
      },
      {
        id: 'inventory-transfers',
        sectionId: 'inventory',
        to: '/inventory/transfers',
        icon: Truck,
        titleKey: 'nav.inventoryTransfers',
        fallbackTitle: 'Transfers',
        keywords: ['transfers', 'ship', 'receive', 'in transit', 'warehouse'],
        permissions: ['transfer.view'],
      },
      {
        id: 'inventory-counts',
        sectionId: 'inventory',
        to: '/inventory/counts',
        icon: ClipboardCheck,
        titleKey: 'nav.inventoryCounts',
        fallbackTitle: 'Stock Counts',
        keywords: ['stock count', 'cycle count', 'variance', 'physical count'],
        permissions: ['inventory.count_view'],
      },
      {
        id: 'inventory-reports',
        sectionId: 'inventory',
        to: '/inventory/reports',
        icon: ChartSpline,
        titleKey: 'nav.inventoryReports',
        fallbackTitle: 'Reports',
        keywords: ['reports', 'valuation', 'reorder', 'analytics', 'aging'],
        permissions: ['inventory.view_valuation', 'inventory.view_stock'],
      },
      {
        id: 'inventory-settings',
        sectionId: 'inventory',
        to: '/inventory/settings',
        icon: SlidersHorizontal,
        titleKey: 'nav.inventorySettings',
        fallbackTitle: 'Settings',
        keywords: ['settings', 'reorder rules', 'snapshots', 'housekeeping'],
        permissions: ['inventory.view_stock', 'inventory.manage_reorder'],
      },
    ],
  },
  {
    id: 'purchasing',
    icon: ShoppingCart,
    titleKey: 'nav.purchase',
    fallbackTitle: 'Purchasing',
    rootTo: '/purchase',
    keywords: ['purchasing', 'procurement', 'suppliers', 'orders', 'invoices'],
    permissions: [
      'purchase.po_view',
      'purchase.requisition_view',
      'supplier.view',
    ],
    items: [
      {
        id: 'purchase-overview',
        sectionId: 'purchasing',
        to: '/purchase',
        icon: PackageSearch,
        titleKey: 'nav.purchaseOverview',
        fallbackTitle: 'Overview',
        keywords: ['purchasing overview', 'spend', 'ap aging', 'exceptions'],
        permissions: ['purchase.po_view', 'purchase.invoice_view'],
      },
      {
        id: 'purchase-requisitions',
        sectionId: 'purchasing',
        to: '/purchase/requisitions',
        icon: ClipboardList,
        titleKey: 'nav.purchaseRequisitions',
        fallbackTitle: 'Requisitions',
        keywords: ['requisitions', 'pr', 'requests', 'approval'],
        permissions: ['purchase.requisition_view'],
      },
      {
        id: 'purchase-orders',
        sectionId: 'purchasing',
        to: '/purchase/orders',
        icon: ShoppingCart,
        titleKey: 'nav.purchaseOrders',
        fallbackTitle: 'Purchase Orders',
        keywords: ['purchase orders', 'po', 'buying', 'supplier orders'],
        permissions: ['purchase.po_view'],
      },
      {
        id: 'purchase-receipts',
        sectionId: 'purchasing',
        to: '/purchase/receipts',
        icon: PackageCheck,
        titleKey: 'nav.purchaseReceipts',
        fallbackTitle: 'Goods Receipts',
        keywords: ['goods receipt', 'grn', 'receiving', 'inbound'],
        permissions: ['purchase.po_receive'],
      },
      {
        id: 'purchase-returns',
        sectionId: 'purchasing',
        to: '/purchase/returns',
        icon: RotateCcw,
        titleKey: 'nav.purchaseReturns',
        fallbackTitle: 'Purchase Returns',
        keywords: ['purchase returns', 'debit note', 'supplier return'],
        permissions: ['purchase.return_manage'],
      },
      {
        id: 'purchase-suppliers',
        sectionId: 'purchasing',
        to: '/purchase/suppliers',
        icon: UsersRound,
        titleKey: 'nav.purchaseSuppliers',
        fallbackTitle: 'Suppliers',
        keywords: ['suppliers', 'vendors', 'contacts', 'crm'],
        permissions: ['supplier.view'],
      },
      {
        id: 'purchase-rfqs',
        sectionId: 'purchasing',
        to: '/purchase/rfqs',
        icon: ClipboardList,
        titleKey: 'nav.purchaseRfqs',
        fallbackTitle: 'RFQs',
        keywords: ['rfq', 'request for quotation', 'sourcing', 'bids'],
        permissions: ['purchase.rfq_view'],
      },
      {
        id: 'purchase-quotations',
        sectionId: 'purchasing',
        to: '/purchase/quotations',
        icon: ReceiptText,
        titleKey: 'nav.purchaseQuotations',
        fallbackTitle: 'Quotations',
        keywords: ['quotations', 'quotes', 'comparison', 'award'],
        permissions: ['purchase.quotation_view'],
      },
      {
        id: 'purchase-approvals',
        sectionId: 'purchasing',
        to: '/purchase/approvals',
        icon: ShieldCheck,
        titleKey: 'nav.purchaseApprovals',
        fallbackTitle: 'Approvals',
        keywords: ['approvals', 'workflow', 'inbox', 'escalation'],
        permissions: ['purchase.approval_action'],
      },
      {
        id: 'purchase-invoices',
        sectionId: 'purchasing',
        to: '/purchase/invoices',
        icon: ReceiptText,
        titleKey: 'nav.purchaseInvoices',
        fallbackTitle: 'Supplier Invoices',
        keywords: ['invoices', 'ap', 'three way match', 'billing'],
        permissions: ['purchase.invoice_view'],
      },
      {
        id: 'purchase-payments',
        sectionId: 'purchasing',
        to: '/purchase/payments',
        icon: BadgePercent,
        titleKey: 'nav.purchasePayments',
        fallbackTitle: 'Payments',
        keywords: ['payments', 'settlement', 'remittance', 'ap'],
        permissions: ['purchase.payment_view'],
      },
    ],
  },
  {
    id: 'restaurant',
    icon: ChefHat,
    titleKey: 'nav.restaurant',
    fallbackTitle: 'Restaurant',
    rootTo: '/restaurant/dashboard',
    keywords: ['restaurant', 'kitchen', 'menu', 'tables', 'service', 'floor'],
    permissions: ['res.dashboard.view'],
    items: [
      {
        id: 'restaurant-dashboard',
        sectionId: 'restaurant',
        to: '/restaurant/dashboard',
        icon: LayoutDashboard,
        titleKey: 'nav.restaurantDashboard',
        fallbackTitle: 'Restaurant Dashboard',
        keywords: ['dashboard', 'kpi', 'sales', 'live', 'overview'],
        permissions: ['res.dashboard.view'],
      },
      {
        id: 'restaurant-terminal',
        sectionId: 'restaurant',
        to: '/restaurant/terminal',
        icon: ConciergeBell,
        titleKey: 'nav.restaurantTerminal',
        fallbackTitle: 'Captain Terminal',
        keywords: ['captain', 'terminal', 'order', 'pos', 'waiter', 'till', 'service'],
        permissions: ['res.orders.create', 'res.cashier.access'],
      },
      {
        id: 'restaurant-tables',
        sectionId: 'restaurant',
        to: '/restaurant/tables',
        icon: ReceiptText,
        titleKey: 'nav.restaurantTables',
        fallbackTitle: 'Live Floor',
        keywords: ['tables', 'service', 'covers', 'floor', 'seating'],
        permissions: ['res.orders.view', 'res.floor.manage'],
      },
      {
        id: 'restaurant-orders',
        sectionId: 'restaurant',
        to: '/restaurant/orders',
        icon: ClipboardList,
        titleKey: 'nav.restaurantOrders',
        fallbackTitle: 'Orders',
        keywords: ['orders', 'tickets', 'takeaway', 'delivery', 'payment'],
        permissions: ['res.orders.view'],
      },
      {
        id: 'restaurant-kitchen',
        sectionId: 'restaurant',
        to: '/restaurant/kitchen',
        icon: ChefHat,
        titleKey: 'nav.restaurantKitchen',
        fallbackTitle: 'Kitchen Board',
        keywords: ['kitchen', 'board', 'prep', 'queue'],
        permissions: ['res.kitchen.access'],
      },
      {
        id: 'restaurant-menu',
        sectionId: 'restaurant',
        to: '/restaurant/menu',
        icon: ShoppingBasket,
        titleKey: 'nav.restaurantMenu',
        fallbackTitle: 'Menu',
        keywords: ['menu', 'items', 'pricing', 'engineering'],
        permissions: ['res.menu.view', 'res.dashboard.view'],
      },
      {
        id: 'restaurant-floor-plan',
        sectionId: 'restaurant',
        to: '/restaurant/floor-plan',
        icon: MapPinned,
        titleKey: 'nav.restaurantFloorPlan',
        fallbackTitle: 'Floor Plan',
        keywords: [
          'floor plan',
          'areas',
          'sections',
          'tables',
          'staff',
          'waiters',
        ],
        permissions: ['res.settings.manage', 'res.floor.manage'],
      },
      {
        id: 'restaurant-reservations',
        sectionId: 'restaurant',
        to: '/restaurant/reservations',
        icon: CalendarClock,
        titleKey: 'nav.restaurantReservations',
        fallbackTitle: 'Reservations',
        keywords: ['reservations', 'bookings', 'calendar', 'guests'],
        permissions: ['res.reservations.view', 'res.reservations.manage'],
      },
      {
        id: 'restaurant-waitlist',
        sectionId: 'restaurant',
        to: '/restaurant/waitlist',
        icon: ListOrdered,
        titleKey: 'nav.restaurantWaitlist',
        fallbackTitle: 'Waitlist',
        keywords: ['waitlist', 'queue', 'walk-in', 'host'],
        permissions: ['res.reservations.view', 'res.reservations.manage'],
      },
      {
        id: 'restaurant-takeaway',
        sectionId: 'restaurant',
        to: '/restaurant/takeaway',
        icon: ShoppingBag,
        titleKey: 'nav.restaurantTakeaway',
        fallbackTitle: 'Takeaway',
        keywords: ['takeaway', 'pickup', 'counter', 'to-go'],
        permissions: ['res.takeaway.view', 'res.takeaway.manage'],
      },
      {
        id: 'restaurant-delivery',
        sectionId: 'restaurant',
        to: '/restaurant/delivery',
        icon: Bike,
        titleKey: 'nav.restaurantDelivery',
        fallbackTitle: 'Delivery',
        keywords: ['delivery', 'dispatch', 'drivers', 'zones'],
        permissions: ['res.delivery.view', 'res.delivery.manage'],
      },
      {
        id: 'restaurant-qr',
        sectionId: 'restaurant',
        to: '/restaurant/qr',
        icon: QrCode,
        titleKey: 'nav.restaurantQr',
        fallbackTitle: 'QR Ordering',
        keywords: ['qr', 'codes', 'campaigns', 'ordering'],
        permissions: ['res.qr.manage'],
      },
      {
        id: 'restaurant-promotions',
        sectionId: 'restaurant',
        to: '/restaurant/promotions',
        icon: BadgePercent,
        titleKey: 'nav.restaurantPromotions',
        fallbackTitle: 'Promotions',
        keywords: ['promotions', 'discounts', 'coupons', 'offers'],
        permissions: ['res.promotions.view', 'res.promotions.manage'],
      },
      {
        id: 'restaurant-gift-cards',
        sectionId: 'restaurant',
        to: '/restaurant/gift-cards',
        icon: Gift,
        titleKey: 'nav.restaurantGiftCards',
        fallbackTitle: 'Gift Cards',
        keywords: ['gift cards', 'stored value', 'reload', 'redeem'],
        permissions: ['res.giftcards.view', 'res.giftcards.manage'],
      },
      {
        id: 'restaurant-events',
        sectionId: 'restaurant',
        to: '/restaurant/events',
        icon: PartyPopper,
        titleKey: 'nav.restaurantEvents',
        fallbackTitle: 'Events & Parties',
        keywords: ['events', 'parties', 'weddings', 'banquet', 'halls'],
        permissions: ['res.events.view', 'res.events.manage'],
      },
      {
        id: 'restaurant-catering',
        sectionId: 'restaurant',
        to: '/restaurant/catering',
        icon: UtensilsCrossed,
        titleKey: 'nav.restaurantCatering',
        fallbackTitle: 'Catering',
        keywords: ['catering', 'corporate', 'outside events', 'jobs'],
        permissions: ['res.catering.view', 'res.catering.manage'],
      },
      {
        id: 'restaurant-reports',
        sectionId: 'restaurant',
        to: '/restaurant/reports',
        icon: ClipboardList,
        titleKey: 'nav.restaurantReports',
        fallbackTitle: 'Reports',
        keywords: ['reports', 'sales', 'items', 'daily'],
        permissions: ['res.reports.view'],
      },
      {
        id: 'restaurant-analytics',
        sectionId: 'restaurant',
        to: '/restaurant/analytics',
        icon: ChartSpline,
        titleKey: 'nav.restaurantAnalytics',
        fallbackTitle: 'Analytics',
        keywords: ['analytics', 'trends', 'heat map', 'performance'],
        permissions: ['res.analytics.view', 'res.reports.view'],
      },
    ],
  },
  {
    id: 'pos',
    icon: ShoppingBasket,
    titleKey: 'nav.pos',
    fallbackTitle: 'POS',
    rootTo: '/pos',
    keywords: ['checkout', 'pos', 'orders', 'returns', 'cashier', 'till', 'register'],
    // Spec 009: was ['dashboard.view', 'res.dashboard.view'], which meant a
    // pos_cashier could not see their own module.
    permissions: ['pos.access', 'pos.dashboard_view'],
    items: [
      {
        id: 'pos-dashboard',
        sectionId: 'pos',
        to: '/pos',
        icon: LayoutDashboard,
        titleKey: 'nav.posDashboard',
        fallbackTitle: 'Dashboard',
        keywords: ['pos', 'dashboard', 'shift', 'today', 'drawer'],
        permissions: ['pos.dashboard_view'],
      },
      {
        id: 'pos-checkout',
        sectionId: 'pos',
        to: '/sell',
        icon: ShoppingBasket,
        titleKey: 'nav.posCheckout',
        fallbackTitle: 'Sell',
        keywords: ['checkout', 'sell', 'basket', 'register', 'scan', 'till'],
        permissions: ['pos.access'],
      },
      {
        id: 'pos-orders',
        sectionId: 'pos',
        to: '/pos/orders',
        icon: ClipboardList,
        titleKey: 'nav.posOrders',
        fallbackTitle: 'Orders',
        keywords: ['orders', 'queue', 'tickets', 'history', 'receipts'],
        permissions: ['pos.orders_view'],
      },
      {
        id: 'pos-returns',
        sectionId: 'pos',
        to: '/pos/returns',
        icon: RotateCcw,
        titleKey: 'nav.posReturns',
        fallbackTitle: 'Returns',
        keywords: ['returns', 'refunds', 'voids', 'exchanges', 'exceptions'],
        permissions: ['pos.returns_view'],
      },
      {
        id: 'pos-sessions',
        sectionId: 'pos',
        to: '/pos/sessions',
        icon: Clock,
        titleKey: 'nav.posSessions',
        fallbackTitle: 'Sessions',
        keywords: ['sessions', 'shift', 'drawer', 'cash', 'variance'],
        permissions: ['pos.sessions_view'],
      },
      {
        id: 'pos-registers',
        sectionId: 'pos',
        to: '/pos/registers',
        icon: Monitor,
        titleKey: 'nav.posRegisters',
        fallbackTitle: 'Registers',
        keywords: ['registers', 'terminals', 'devices', 'pairing'],
        permissions: ['pos.registers_view'],
      },
      {
        id: 'pos-shift-reports',
        sectionId: 'pos',
        to: '/pos/shift-reports',
        icon: FileText,
        titleKey: 'nav.posShiftReports',
        fallbackTitle: 'Shift Reports',
        keywords: ['x report', 'z report', 'shift', 'close', 'reconcile'],
        permissions: ['pos.shift_reports_view'],
      },
      {
        id: 'pos-reports',
        sectionId: 'pos',
        to: '/pos/reports',
        icon: ChartBar,
        titleKey: 'nav.posReports',
        fallbackTitle: 'Reports',
        keywords: ['reports', 'analytics', 'tender', 'cashier', 'hourly', 'margin'],
        permissions: ['pos.reports_view'],
      },
      {
        id: 'pos-promotions',
        sectionId: 'pos',
        to: '/pos/promotions',
        icon: Percent,
        titleKey: 'nav.posPromotions',
        fallbackTitle: 'Promotions',
        keywords: ['promotions', 'offers', 'coupons', 'bogo', 'happy hour'],
        permissions: ['pos.promotions_view'],
      },
      {
        id: 'pos-gift-cards',
        sectionId: 'pos',
        to: '/pos/gift-cards',
        icon: Gift,
        titleKey: 'nav.posGiftCards',
        fallbackTitle: 'Gift Cards',
        keywords: ['gift cards', 'vouchers', 'store credit', 'balance'],
        permissions: ['pos.gift_cards_view'],
      },
      {
        id: 'pos-settings',
        sectionId: 'pos',
        to: '/pos/settings',
        icon: Settings,
        titleKey: 'nav.posSettings',
        fallbackTitle: 'POS Settings',
        keywords: ['settings', 'configuration', 'tenders', 'reasons', 'receipts'],
        permissions: ['pos.settings_view'],
      },
    ],
  },
  {
    id: 'crm',
    icon: HeartHandshake,
    titleKey: 'nav.crm',
    fallbackTitle: 'CRM',
    rootTo: '/crm/customers',
    keywords: ['crm', 'customers', 'loyalty', 'segments', 'analytics'],
    permissions: ['crm.view', 'crm.loyalty_view'],
    items: [
      {
        id: 'crm-dashboard',
        sectionId: 'crm',
        to: '/crm/dashboard',
        icon: LayoutDashboard,
        titleKey: 'nav.crmDashboard',
        fallbackTitle: 'CRM Dashboard',
        keywords: ['crm', 'dashboard', 'overview', 'kpis', 'churn', 'revenue'],
        permissions: ['crm.analytics_view'],
      },
      {
        id: 'crm-customers',
        sectionId: 'crm',
        to: '/crm/customers',
        icon: HeartHandshake,
        titleKey: 'nav.crmCustomers',
        fallbackTitle: 'Customers 360',
        keywords: [
          'crm',
          'customers',
          '360',
          'profiles',
          'timeline',
          'consent',
        ],
        permissions: ['crm.view'],
      },
      {
        id: 'crm-loyalty',
        sectionId: 'crm',
        to: '/crm/loyalty',
        icon: Award,
        titleKey: 'nav.crmLoyalty',
        fallbackTitle: 'Loyalty',
        keywords: ['loyalty', 'points', 'tiers', 'rewards', 'wallet'],
        permissions: ['crm.loyalty_view'],
      },
      {
        id: 'crm-segments',
        sectionId: 'crm',
        to: '/crm/segments',
        icon: UsersRound,
        titleKey: 'nav.crmSegments',
        fallbackTitle: 'Segments',
        keywords: ['segments', 'audiences', 'targeting', 'rules'],
        permissions: ['crm.segment_view'],
      },
      {
        id: 'crm-analytics',
        sectionId: 'crm',
        to: '/crm/analytics',
        icon: ChartSpline,
        titleKey: 'nav.crmAnalytics',
        fallbackTitle: 'Customer Analytics',
        keywords: ['analytics', 'clv', 'rfm', 'churn', 'retention', 'kpis'],
        permissions: ['crm.analytics_view'],
      },
    ],
  },
  {
    id: 'finance',
    icon: Landmark,
    titleKey: 'nav.finance',
    fallbackTitle: 'Financial Management',
    rootTo: '/finance/dashboard',
    keywords: [
      'finance',
      'accounting',
      'ledger',
      'gl',
      'journals',
      'ar',
      'ap',
      'cash',
      'bank',
      'budget',
      'assets',
      'reports',
    ],
    permissions: ['finance.account_view', 'finance.journal_view'],
    items: [
      {
        id: 'finance-dashboard',
        sectionId: 'finance',
        to: '/finance/dashboard',
        icon: LayoutDashboard,
        titleKey: 'nav.financeDashboard',
        fallbackTitle: 'Finance Dashboard',
        keywords: ['cfo', 'dashboard', 'overview', 'kpis', 'profit', 'cash'],
        permissions: ['finance.account_view', 'finance.journal_view'],
      },
      {
        id: 'finance-accounts',
        sectionId: 'finance',
        to: '/finance/accounts',
        icon: Landmark,
        titleKey: 'nav.financeAccounts',
        fallbackTitle: 'Chart of Accounts',
        keywords: ['chart of accounts', 'gl', 'accounts', 'ledger', 'coa'],
        permissions: ['finance.account_view'],
      },
      {
        id: 'finance-journal-types',
        sectionId: 'finance',
        to: '/finance/journal-types',
        icon: ListOrdered,
        titleKey: 'nav.financeJournalTypes',
        fallbackTitle: 'Journal Types',
        keywords: ['journal types', 'daybooks', 'numbering', 'series'],
        permissions: ['finance.journal_view'],
      },
      {
        id: 'finance-journals',
        sectionId: 'finance',
        to: '/finance/journals',
        icon: BookOpenCheck,
        titleKey: 'nav.financeJournals',
        fallbackTitle: 'Journal Entries',
        keywords: ['journal', 'entries', 'posting', 'double entry', 'voucher'],
        permissions: ['finance.journal_view'],
      },
      {
        id: 'finance-posting-queue',
        sectionId: 'finance',
        to: '/finance/posting-queue',
        icon: Inbox,
        titleKey: 'nav.financePostingQueue',
        fallbackTitle: 'Posting Queue',
        keywords: ['posting queue', 'events', 'automation', 'exceptions'],
        permissions: ['finance.posting_manage', 'finance.journal_view'],
      },
      {
        id: 'finance-recurring',
        sectionId: 'finance',
        to: '/finance/recurring-journals',
        icon: Repeat,
        titleKey: 'nav.financeRecurring',
        fallbackTitle: 'Recurring Journals',
        keywords: ['recurring', 'templates', 'accruals', 'schedule'],
        permissions: ['finance.journal_create'],
      },
      {
        id: 'finance-ar-customers',
        sectionId: 'finance',
        to: '/finance/receivables/customers',
        icon: UsersRound,
        titleKey: 'nav.financeArCustomers',
        fallbackTitle: 'AR Customers',
        keywords: ['receivable', 'customers', 'aging', 'credit'],
        permissions: ['finance.account_view'],
      },
      {
        id: 'finance-customer-ledger',
        sectionId: 'finance',
        to: '/finance/receivables/ledger',
        icon: BookUser,
        titleKey: 'nav.financeCustomerLedger',
        fallbackTitle: 'Customer Ledger',
        keywords: ['customer ledger', 'receivable', 'open items'],
        permissions: ['finance.account_view'],
      },
      {
        id: 'finance-customer-payments',
        sectionId: 'finance',
        to: '/finance/receivables/payments',
        icon: HandCoins,
        titleKey: 'nav.financeCustomerPayments',
        fallbackTitle: 'Customer Payments',
        keywords: ['receipts', 'customer payments', 'allocation'],
        permissions: ['finance.account_view'],
      },
      {
        id: 'finance-credit-notes',
        sectionId: 'finance',
        to: '/finance/receivables/credit-notes',
        icon: ReceiptText,
        titleKey: 'nav.financeCreditNotes',
        fallbackTitle: 'Credit Notes',
        keywords: ['credit notes', 'refund', 'receivable'],
        permissions: ['finance.account_view'],
      },
      {
        id: 'finance-customer-statements',
        sectionId: 'finance',
        to: '/finance/receivables/statements',
        icon: FileText,
        titleKey: 'nav.financeCustomerStatements',
        fallbackTitle: 'Customer Statements',
        keywords: ['statements', 'receivable', 'dunning'],
        permissions: ['finance.account_view'],
      },
      {
        id: 'finance-vendors',
        sectionId: 'finance',
        to: '/finance/payables/vendors',
        icon: Truck,
        titleKey: 'nav.financeVendors',
        fallbackTitle: 'Vendors',
        keywords: ['payable', 'vendors', 'suppliers', 'aging'],
        permissions: ['finance.account_view'],
      },
      {
        id: 'finance-vendor-ledger',
        sectionId: 'finance',
        to: '/finance/payables/ledger',
        icon: BookUser,
        titleKey: 'nav.financeVendorLedger',
        fallbackTitle: 'Vendor Ledger',
        keywords: ['vendor ledger', 'payable', 'open items'],
        permissions: ['finance.account_view'],
      },
      {
        id: 'finance-vendor-payments',
        sectionId: 'finance',
        to: '/finance/payables/payments',
        icon: HandCoins,
        titleKey: 'nav.financeVendorPayments',
        fallbackTitle: 'Vendor Payments',
        keywords: ['vendor payments', 'payment run', 'remittance'],
        permissions: ['finance.account_view'],
      },
      {
        id: 'finance-debit-notes',
        sectionId: 'finance',
        to: '/finance/payables/debit-notes',
        icon: ReceiptText,
        titleKey: 'nav.financeDebitNotes',
        fallbackTitle: 'Debit Notes',
        keywords: ['debit notes', 'payable', 'vendor return'],
        permissions: ['finance.account_view'],
      },
      {
        id: 'finance-cash-accounts',
        sectionId: 'finance',
        to: '/finance/cash/accounts',
        icon: Wallet,
        titleKey: 'nav.financeCashAccounts',
        fallbackTitle: 'Cash Accounts',
        keywords: ['cash', 'cashbox', 'till', 'float'],
        permissions: ['finance.account_view'],
      },
      {
        id: 'finance-cash-transactions',
        sectionId: 'finance',
        to: '/finance/cash/transactions',
        icon: ArrowLeftRight,
        titleKey: 'nav.financeCashTransactions',
        fallbackTitle: 'Cash Transactions',
        keywords: ['cash transactions', 'receipts', 'disbursements'],
        permissions: ['finance.account_view'],
      },
      {
        id: 'finance-cash-sessions',
        sectionId: 'finance',
        to: '/finance/cash/sessions',
        icon: ClipboardCheck,
        titleKey: 'nav.financeCashSessions',
        fallbackTitle: 'Cash Sessions',
        keywords: ['cash sessions', 'count', 'variance', 'closing'],
        permissions: ['finance.account_view'],
      },
      {
        id: 'finance-petty-cash',
        sectionId: 'finance',
        to: '/finance/cash/petty-cash',
        icon: Coins,
        titleKey: 'nav.financePettyCash',
        fallbackTitle: 'Petty Cash',
        keywords: ['petty cash', 'imprest', 'replenish'],
        permissions: ['finance.account_view'],
      },
      {
        id: 'finance-bank-accounts',
        sectionId: 'finance',
        to: '/finance/banking/accounts',
        icon: Landmark,
        titleKey: 'nav.financeBankAccounts',
        fallbackTitle: 'Bank Accounts',
        keywords: ['bank', 'accounts', 'iban', 'balance'],
        permissions: ['finance.account_view'],
      },
      {
        id: 'finance-bank-transactions',
        sectionId: 'finance',
        to: '/finance/banking/transactions',
        icon: ArrowLeftRight,
        titleKey: 'nav.financeBankTransactions',
        fallbackTitle: 'Bank Transactions',
        keywords: ['bank transactions', 'deposits', 'withdrawals'],
        permissions: ['finance.account_view'],
      },
      {
        id: 'finance-bank-reconciliation',
        sectionId: 'finance',
        to: '/finance/banking/reconciliation',
        icon: GitCompareArrows,
        titleKey: 'nav.financeBankReconciliation',
        fallbackTitle: 'Bank Reconciliation',
        keywords: ['reconciliation', 'matching', 'statement'],
        permissions: ['finance.account_view'],
      },
      {
        id: 'finance-cheques',
        sectionId: 'finance',
        to: '/finance/banking/cheques',
        icon: ScrollText,
        titleKey: 'nav.financeCheques',
        fallbackTitle: 'Cheques',
        keywords: ['cheques', 'pdc', 'post dated', 'clearing'],
        permissions: ['finance.account_view'],
      },
      {
        id: 'finance-cost-centers',
        sectionId: 'finance',
        to: '/finance/cost/cost-centers',
        icon: Network,
        titleKey: 'nav.financeCostCenters',
        fallbackTitle: 'Cost Centers',
        keywords: ['cost centers', 'dimensions', 'allocation'],
        permissions: ['finance.account_view'],
      },
      {
        id: 'finance-departments',
        sectionId: 'finance',
        to: '/finance/cost/departments',
        icon: FolderTree,
        titleKey: 'nav.financeDepartments',
        fallbackTitle: 'Departments',
        keywords: ['departments', 'dimensions', 'analysis'],
        permissions: ['finance.account_view'],
      },
      {
        id: 'finance-projects',
        sectionId: 'finance',
        to: '/finance/cost/projects',
        icon: FolderKanban,
        titleKey: 'nav.financeProjects',
        fallbackTitle: 'Projects',
        keywords: ['projects', 'profitability', 'budget'],
        permissions: ['finance.account_view'],
      },
      {
        id: 'finance-budget-plans',
        sectionId: 'finance',
        to: '/finance/budgets/plans',
        icon: PiggyBank,
        titleKey: 'nav.financeBudgetPlans',
        fallbackTitle: 'Budget Plans',
        keywords: ['budget', 'plans', 'forecast', 'monthly'],
        permissions: ['finance.account_view'],
      },
      {
        id: 'finance-budget-monitoring',
        sectionId: 'finance',
        to: '/finance/budgets/monitoring',
        icon: TrendingUp,
        titleKey: 'nav.financeBudgetMonitoring',
        fallbackTitle: 'Budget Monitoring',
        keywords: ['budget', 'variance', 'monitoring', 'actual'],
        permissions: ['finance.account_view'],
      },
      {
        id: 'finance-asset-categories',
        sectionId: 'finance',
        to: '/finance/assets/categories',
        icon: Layers,
        titleKey: 'nav.financeAssetCategories',
        fallbackTitle: 'Asset Categories',
        keywords: ['assets', 'categories', 'depreciation method'],
        permissions: ['finance.account_view'],
      },
      {
        id: 'finance-assets',
        sectionId: 'finance',
        to: '/finance/assets/register',
        icon: Building2,
        titleKey: 'nav.financeAssets',
        fallbackTitle: 'Assets',
        keywords: ['fixed assets', 'register', 'disposal'],
        permissions: ['finance.account_view'],
      },
      {
        id: 'finance-depreciation',
        sectionId: 'finance',
        to: '/finance/assets/depreciation',
        icon: TrendingDown,
        titleKey: 'nav.financeDepreciation',
        fallbackTitle: 'Depreciation',
        keywords: ['depreciation', 'schedule', 'run'],
        permissions: ['finance.account_view'],
      },
      {
        id: 'finance-fiscal',
        sectionId: 'finance',
        to: '/finance/fiscal',
        icon: CalendarRange,
        titleKey: 'nav.financeFiscal',
        fallbackTitle: 'Fiscal Calendar',
        keywords: ['fiscal year', 'periods', 'closing', 'locks'],
        permissions: ['finance.fiscal_manage', 'finance.journal_view'],
      },
      {
        id: 'finance-closing',
        sectionId: 'finance',
        to: '/finance/closing',
        icon: ClipboardCheck,
        titleKey: 'nav.financeClosing',
        fallbackTitle: 'Closing Wizard',
        keywords: ['closing', 'year end', 'period close', 'checklist'],
        permissions: ['finance.fiscal_manage'],
      },
      {
        id: 'finance-settings',
        sectionId: 'finance',
        to: '/finance/settings',
        icon: Settings2,
        titleKey: 'nav.financeSettings',
        fallbackTitle: 'Financial Settings',
        keywords: [
          'settings',
          'default accounts',
          'currencies',
          'exchange rates',
          'posting rules',
          'account mapping',
        ],
        permissions: ['finance.settings_manage', 'finance.posting_manage'],
      },
      {
        id: 'finance-tax-settings',
        sectionId: 'finance',
        to: '/finance/settings/tax',
        icon: Percent,
        titleKey: 'nav.financeTaxSettings',
        fallbackTitle: 'Tax Settings',
        keywords: ['tax', 'vat', 'withholding', 'returns'],
        permissions: ['finance.settings_manage'],
      },
      {
        id: 'finance-reports',
        sectionId: 'finance',
        to: '/finance/reports',
        icon: ChartSpline,
        titleKey: 'nav.financeReports',
        fallbackTitle: 'Financial Reports',
        keywords: [
          'reports',
          'trial balance',
          'balance sheet',
          'income statement',
          'p&l',
        ],
        permissions: ['finance.journal_view'],
      },
    ],
  },
  {
    id: 'hr',
    icon: UsersRound,
    titleKey: 'nav.hr',
    fallbackTitle: 'Human Resources',
    rootTo: '/hr',
    keywords: [
      'hr',
      'human resources',
      'hcm',
      'people',
      'employees',
      'payroll',
    ],
    permissions: ['hr.analytics_view', 'hr.employee_view', 'hr.org_view'],
    items: [
      {
        id: 'hr-overview',
        sectionId: 'hr',
        to: '/hr',
        icon: ChartSpline,
        titleKey: 'nav.hr',
        fallbackTitle: 'HR Overview',
        keywords: ['hr overview', 'dashboard', 'headcount', 'workforce'],
        permissions: ['hr.analytics_view'],
      },
      {
        id: 'hr-organization',
        sectionId: 'hr',
        to: '/hr/organization',
        icon: Network,
        titleKey: 'nav.hrOrganization',
        fallbackTitle: 'Organization',
        keywords: [
          'organization',
          'org chart',
          'hierarchy',
          'companies',
          'branches',
        ],
        permissions: ['hr.org_view'],
      },
      {
        id: 'hr-departments',
        sectionId: 'hr',
        to: '/hr/departments',
        icon: FolderTree,
        titleKey: 'nav.hrDepartments',
        fallbackTitle: 'Departments',
        keywords: ['departments', 'sections', 'divisions', 'units'],
        permissions: ['hr.org_view'],
      },
      {
        id: 'hr-positions',
        sectionId: 'hr',
        to: '/hr/positions',
        icon: BadgeCheck,
        titleKey: 'nav.hrPositions',
        fallbackTitle: 'Positions',
        keywords: ['positions', 'jobs', 'roles', 'titles'],
        permissions: ['hr.org_view'],
      },
      {
        id: 'hr-job-grades',
        sectionId: 'hr',
        to: '/hr/job-grades',
        icon: Layers,
        titleKey: 'nav.hrJobGrades',
        fallbackTitle: 'Job Grades',
        keywords: ['job grades', 'salary bands', 'levels', 'pay scale'],
        permissions: ['hr.org_view'],
      },
      {
        id: 'hr-cost-centers',
        sectionId: 'hr',
        to: '/hr/cost-centers',
        icon: Landmark,
        titleKey: 'nav.hrCostCenters',
        fallbackTitle: 'Cost Centers',
        keywords: ['cost centers', 'budget', 'allocation'],
        permissions: ['hr.org_view'],
      },
      {
        id: 'hr-employees',
        sectionId: 'hr',
        to: '/hr/employees',
        icon: UsersRound,
        titleKey: 'nav.hrEmployees',
        fallbackTitle: 'Employees',
        keywords: ['employees', 'staff', 'people', 'profiles', 'headcount'],
        permissions: ['hr.employee_view'],
      },
      {
        id: 'hr-recruitment',
        sectionId: 'hr',
        to: '/hr/recruitment',
        icon: ClipboardList,
        titleKey: 'nav.hrRecruitment',
        fallbackTitle: 'Recruitment',
        keywords: [
          'recruitment',
          'ats',
          'vacancies',
          'candidates',
          'interviews',
          'offers',
        ],
        permissions: ['hr.recruitment_view'],
      },
      {
        id: 'hr-onboarding',
        sectionId: 'hr',
        to: '/hr/onboarding',
        icon: ClipboardCheck,
        titleKey: 'nav.hrOnboarding',
        fallbackTitle: 'Onboarding',
        keywords: ['onboarding', 'tasks', 'new hire', 'checklist'],
        permissions: ['hr.recruitment_view'],
      },
      {
        id: 'hr-attendance',
        sectionId: 'hr',
        to: '/hr/attendance',
        icon: CalendarClock,
        titleKey: 'nav.hrAttendance',
        fallbackTitle: 'Time & Attendance',
        keywords: ['attendance', 'time', 'shifts', 'punches', 'overtime'],
        permissions: ['hr.attendance_view'],
      },
      {
        id: 'hr-leave',
        sectionId: 'hr',
        to: '/hr/leave',
        icon: PackageCheck,
        titleKey: 'nav.hrLeave',
        fallbackTitle: 'Leave',
        keywords: ['leave', 'time off', 'vacation', 'balances', 'requests'],
        permissions: ['hr.leave_view'],
      },
      {
        id: 'hr-payroll',
        sectionId: 'hr',
        to: '/hr/payroll',
        icon: Banknote,
        titleKey: 'nav.hrPayroll',
        fallbackTitle: 'Payroll',
        keywords: ['payroll', 'salary', 'payslip', 'runs', 'components'],
        permissions: ['hr.payroll_view'],
      },
      {
        id: 'hr-performance',
        sectionId: 'hr',
        to: '/hr/performance',
        icon: TrendingUp,
        titleKey: 'nav.hrPerformance',
        fallbackTitle: 'Performance',
        keywords: ['performance', 'goals', 'kpis', 'reviews', 'appraisal'],
        permissions: ['hr.performance_view'],
      },
      {
        id: 'hr-training',
        sectionId: 'hr',
        to: '/hr/training',
        icon: Award,
        titleKey: 'nav.hrTraining',
        fallbackTitle: 'Learning',
        keywords: ['training', 'learning', 'courses', 'certificates'],
        permissions: ['hr.training_manage'],
      },
      {
        id: 'hr-career',
        sectionId: 'hr',
        to: '/hr/career',
        icon: BadgeCheck,
        titleKey: 'nav.hrCareer',
        fallbackTitle: 'Career',
        keywords: ['career', 'succession', 'promotions', 'talent'],
        permissions: ['hr.employee_view'],
      },
      {
        id: 'hr-workforce',
        sectionId: 'hr',
        to: '/hr/workforce',
        icon: Network,
        titleKey: 'nav.hrWorkforce',
        fallbackTitle: 'Workforce Planning',
        keywords: ['workforce', 'planning', 'skills', 'headcount', 'gap'],
        permissions: ['hr.employee_view'],
      },
      {
        id: 'hr-budgeting',
        sectionId: 'hr',
        to: '/hr/budgeting',
        icon: Landmark,
        titleKey: 'nav.hrBudgeting',
        fallbackTitle: 'HR Budgeting',
        keywords: ['budget', 'salary budget', 'variance', 'actual'],
        permissions: ['hr.analytics_view'],
      },
      {
        id: 'hr-self-service',
        sectionId: 'hr',
        to: '/hr/self-service',
        icon: BellRing,
        titleKey: 'nav.hrSelfService',
        fallbackTitle: 'Self Service',
        keywords: ['self service', 'ess', 'requests', 'announcements'],
        permissions: ['hr.employee_view'],
      },
      {
        id: 'hr-assets',
        sectionId: 'hr',
        to: '/hr/assets',
        icon: PackageSearch,
        titleKey: 'nav.hrAssets',
        fallbackTitle: 'Assets',
        keywords: ['assets', 'laptop', 'vehicle', 'accountability'],
        permissions: ['hr.employee_view'],
      },
      {
        id: 'hr-expenses',
        sectionId: 'hr',
        to: '/hr/expenses',
        icon: ReceiptText,
        titleKey: 'nav.hrExpenses',
        fallbackTitle: 'Travel & Expense',
        keywords: ['expense', 'travel', 'claims', 'reimbursement'],
        permissions: ['hr.expense_view'],
      },
      {
        id: 'hr-analytics',
        sectionId: 'hr',
        to: '/hr/analytics',
        icon: ChartSpline,
        titleKey: 'nav.hrAnalytics',
        fallbackTitle: 'HR Analytics',
        keywords: ['analytics', 'headcount', 'turnover', 'dashboard'],
        permissions: ['hr.analytics_view'],
      },
    ],
  },
  {
    id: 'systemAdmin',
    icon: ShieldCheck,
    titleKey: 'nav.systemAdmin',
    fallbackTitle: 'System Admin',
    rootTo: '/settings/users',
    keywords: ['system', 'users', 'notifications', 'integrations', 'admin'],
    permissions: ['tenant.manage_settings', 'res.settings.manage', 'user.view'],
    items: [
      {
        id: 'settings-profile',
        sectionId: 'systemAdmin',
        to: '/profile',
        icon: UsersRound,
        titleKey: 'nav.profile',
        fallbackTitle: 'My Profile',
        keywords: ['profile', 'account', 'self service', 'identity'],
        permissions: ['profile.view_self'],
      },
      {
        id: 'settings-security',
        sectionId: 'systemAdmin',
        to: '/settings/security',
        icon: ShieldCheck,
        titleKey: 'nav.systemSecurity',
        fallbackTitle: 'Security Center',
        keywords: [
          'security',
          'rbac',
          'modules',
          'screens',
          'registry',
          'audit',
        ],
        permissions: [
          'tenant.manage_settings',
          'res.settings.manage',
          'user.view',
        ],
      },
      {
        id: 'settings-roles',
        sectionId: 'systemAdmin',
        to: '/settings/roles',
        icon: UsersRound,
        titleKey: 'nav.systemRoles',
        fallbackTitle: 'Roles',
        keywords: ['roles', 'rbac', 'permissions', 'custom roles'],
        permissions: ['role.view', 'role.manage'],
      },
      {
        id: 'settings-modules',
        sectionId: 'systemAdmin',
        to: '/settings/modules',
        icon: Boxes,
        titleKey: 'nav.systemModules',
        fallbackTitle: 'Modules',
        keywords: ['modules', 'menus', 'navigation'],
        permissions: ['module.manage'],
      },
      {
        id: 'settings-access',
        sectionId: 'systemAdmin',
        to: '/settings/access',
        icon: ShieldCheck,
        titleKey: 'nav.systemAccess',
        fallbackTitle: 'Access Control',
        keywords: ['access', 'permissions', 'overrides', 'rbac'],
        permissions: ['user.view'],
      },
      {
        id: 'settings-users',
        sectionId: 'systemAdmin',
        to: '/settings/users',
        icon: UsersRound,
        titleKey: 'nav.systemUsers',
        fallbackTitle: 'Users & Roles',
        keywords: ['users', 'roles', 'permissions', 'access'],
        permissions: ['user.view'],
      },
      {
        id: 'settings-notifications',
        sectionId: 'systemAdmin',
        to: '/settings/notifications',
        icon: BellRing,
        titleKey: 'nav.systemNotifications',
        fallbackTitle: 'Notifications',
        keywords: ['notifications', 'alerts', 'delivery', 'signals'],
        permissions: ['tenant.manage_settings', 'res.settings.manage'],
      },
      {
        id: 'settings-integrations',
        sectionId: 'systemAdmin',
        to: '/settings/integrations',
        icon: PlugZap,
        titleKey: 'nav.systemIntegrations',
        fallbackTitle: 'Integrations',
        keywords: ['integrations', 'apis', 'connections', 'webhooks'],
        permissions: ['tenant.manage_settings', 'res.settings.manage'],
      },
      {
        id: 'settings-organization',
        sectionId: 'systemAdmin',
        to: '/settings/organization',
        icon: Building2,
        titleKey: 'nav.systemOrganization',
        fallbackTitle: 'Organization Profile',
        keywords: ['organization', 'company', 'profile', 'address', 'currency', 'timezone', 'tax'],
        permissions: ['tenant.view'],
      },
      {
        id: 'settings-lookups',
        sectionId: 'systemAdmin',
        to: '/settings/lookups',
        icon: ListOrdered,
        titleKey: 'nav.systemLookups',
        fallbackTitle: 'Lookups & Reference Data',
        keywords: ['lookup', 'reference', 'code list', 'dropdown', 'options', 'master data'],
        permissions: ['lookup.view'],
      },
      {
        id: 'settings-geography',
        sectionId: 'systemAdmin',
        to: '/settings/geography',
        icon: MapPinned,
        titleKey: 'nav.systemGeography',
        fallbackTitle: 'Geography & Zones',
        keywords: ['country', 'state', 'city', 'area', 'delivery zone', 'geography'],
        permissions: ['lookup.view'],
      },
    ],
  },
  // --- School Management (spec 010) ------------------------------------------
  {
    id: 'school',
    icon: GraduationCap,
    titleKey: 'nav.school',
    fallbackTitle: 'School',
    rootTo: '/school',
    keywords: ['school', 'education', 'academy', 'campus'],
    permissions: ['school.setup.view', 'school.reports.view'],
    items: [
      {
        id: 'school-dashboard',
        sectionId: 'school',
        to: '/school',
        icon: LayoutDashboard,
        titleKey: 'nav.schoolDashboard',
        fallbackTitle: 'Dashboard',
        keywords: ['school dashboard', 'principal', 'overview', 'kpi'],
        permissions: ['school.reports.view'],
      },
      {
        id: 'school-setup',
        sectionId: 'school',
        to: '/school/setup',
        icon: School,
        titleKey: 'nav.schoolSetup',
        fallbackTitle: 'School Profile',
        keywords: ['school profile', 'setup', 'identity', 'branding'],
        permissions: ['school.setup.view'],
      },
      {
        id: 'school-campuses',
        sectionId: 'school',
        to: '/school/setup/campuses',
        icon: Building2,
        titleKey: 'nav.schoolCampuses',
        fallbackTitle: 'Campuses',
        keywords: ['campus', 'branch', 'site', 'location'],
        permissions: ['school.setup.view'],
      },
      {
        id: 'school-academic-years',
        sectionId: 'school',
        to: '/school/setup/academic-years',
        icon: CalendarRange,
        titleKey: 'nav.schoolAcademicYears',
        fallbackTitle: 'Academic Years',
        keywords: ['academic year', 'session', 'year'],
        permissions: ['school.setup.view'],
      },
      {
        id: 'school-terms',
        sectionId: 'school',
        to: '/school/setup/terms',
        icon: CalendarClock,
        titleKey: 'nav.schoolTerms',
        fallbackTitle: 'Terms & Semesters',
        keywords: ['term', 'semester', 'quarter'],
        permissions: ['school.setup.view'],
      },
      {
        id: 'school-grade-levels',
        sectionId: 'school',
        to: '/school/setup/grade-levels',
        icon: Layers,
        titleKey: 'nav.schoolGradeLevels',
        fallbackTitle: 'Grade Levels',
        keywords: ['grade', 'level', 'stage', 'year group'],
        permissions: ['school.setup.view'],
      },
      {
        id: 'school-classes',
        sectionId: 'school',
        to: '/school/setup/classes',
        icon: Users,
        titleKey: 'nav.schoolClasses',
        fallbackTitle: 'Classes',
        keywords: ['class', 'homeroom', 'cohort'],
        permissions: ['school.setup.view'],
      },
      {
        id: 'school-sections',
        sectionId: 'school',
        to: '/school/setup/sections',
        icon: SquareStack,
        titleKey: 'nav.schoolSections',
        fallbackTitle: 'Sections',
        keywords: ['section', 'division', 'stream'],
        permissions: ['school.setup.view'],
      },
      {
        id: 'school-subjects',
        sectionId: 'school',
        to: '/school/setup/subjects',
        icon: BookOpen,
        titleKey: 'nav.schoolSubjects',
        fallbackTitle: 'Subjects',
        keywords: ['subject', 'course', 'elective', 'curriculum'],
        permissions: ['school.setup.view'],
      },
      {
        id: 'school-rooms',
        sectionId: 'school',
        to: '/school/setup/rooms',
        icon: DoorOpen,
        titleKey: 'nav.schoolRooms',
        fallbackTitle: 'Rooms',
        keywords: ['room', 'classroom', 'lab', 'hall'],
        permissions: ['school.setup.view'],
      },
      {
        id: 'school-calendar',
        sectionId: 'school',
        to: '/school/setup/calendar',
        icon: CalendarDays,
        titleKey: 'nav.schoolCalendar',
        fallbackTitle: 'Calendar & Holidays',
        keywords: ['calendar', 'holiday', 'event', 'bell schedule'],
        permissions: ['school.setup.view'],
      },
      {
        id: 'school-grading',
        sectionId: 'school',
        to: '/school/setup/grading',
        icon: Award,
        titleKey: 'nav.schoolGrading',
        fallbackTitle: 'Grading Rules',
        keywords: ['grading scale', 'gpa', 'band', 'pass mark'],
        permissions: ['school.setup.view'],
      },
      {
        id: 'school-promotion-rules',
        sectionId: 'school',
        to: '/school/setup/promotion-rules',
        icon: TrendingUp,
        titleKey: 'nav.schoolPromotionRules',
        fallbackTitle: 'Promotion Rules',
        keywords: ['promotion', 'retention', 'criteria'],
        permissions: ['school.setup.view'],
      },
    ],
  },
  {
    id: 'schoolAdmissions',
    icon: FolderKanban,
    titleKey: 'nav.schoolAdmissionsSection',
    fallbackTitle: 'Admissions',
    rootTo: '/school/admissions',
    keywords: ['admissions', 'enrollment', 'applicants', 'intake'],
    permissions: ['school.admissions.view'],
    items: [
      {
        id: 'school-admissions-pipeline',
        sectionId: 'schoolAdmissions',
        to: '/school/admissions',
        icon: FolderKanban,
        titleKey: 'nav.schoolAdmissionsPipeline',
        fallbackTitle: 'Pipeline',
        keywords: ['pipeline', 'funnel', 'stages', 'kanban'],
        permissions: ['school.admissions.view'],
      },
      {
        id: 'school-inquiries',
        sectionId: 'schoolAdmissions',
        to: '/school/admissions/inquiries',
        icon: Inbox,
        titleKey: 'nav.schoolInquiries',
        fallbackTitle: 'Inquiries',
        keywords: ['inquiry', 'lead', 'enquiry', 'prospect'],
        permissions: ['school.admissions.view'],
      },
      {
        id: 'school-applications',
        sectionId: 'schoolAdmissions',
        to: '/school/admissions/applications',
        icon: FileText,
        titleKey: 'nav.schoolApplications',
        fallbackTitle: 'Applications',
        keywords: ['application', 'applicant', 'form'],
        permissions: ['school.admissions.view'],
      },
      {
        id: 'school-admission-documents',
        sectionId: 'schoolAdmissions',
        to: '/school/admissions/documents',
        icon: BadgeCheck,
        titleKey: 'nav.schoolAdmissionDocuments',
        fallbackTitle: 'Document Verification',
        keywords: ['documents', 'verification', 'attachments'],
        permissions: ['school.admissions.view'],
      },
      {
        id: 'school-admission-scheduling',
        sectionId: 'schoolAdmissions',
        to: '/school/admissions/scheduling',
        icon: CalendarCheck,
        titleKey: 'nav.schoolAdmissionScheduling',
        fallbackTitle: 'Interviews & Tests',
        keywords: ['interview', 'test', 'assessment', 'schedule'],
        permissions: ['school.admissions.view'],
      },
      {
        id: 'school-admission-review',
        sectionId: 'schoolAdmissions',
        to: '/school/admissions/review',
        icon: ClipboardCheck,
        titleKey: 'nav.schoolAdmissionReview',
        fallbackTitle: 'Review & Decisions',
        keywords: ['review', 'approve', 'reject', 'waitlist'],
        permissions: ['school.admissions.approve'],
      },
      {
        id: 'school-enrolled',
        sectionId: 'schoolAdmissions',
        to: '/school/admissions/enrolled',
        icon: UserPlus,
        titleKey: 'nav.schoolEnrolled',
        fallbackTitle: 'Enrolled Students',
        keywords: ['enrolled', 'enrollment', 'admitted'],
        permissions: ['school.admissions.view'],
      },
    ],
  },
  {
    id: 'schoolStudents',
    icon: BookUser,
    titleKey: 'nav.schoolStudentsSection',
    fallbackTitle: 'Students',
    rootTo: '/school/students',
    keywords: ['students', 'pupils', 'learners', 'guardians'],
    permissions: ['school.students.view'],
    items: [
      {
        id: 'school-students',
        sectionId: 'schoolStudents',
        to: '/school/students',
        icon: BookUser,
        titleKey: 'nav.schoolStudents',
        fallbackTitle: 'Students',
        keywords: ['student', 'pupil', 'directory', 'roster'],
        permissions: ['school.students.view'],
      },
      {
        id: 'school-guardians',
        sectionId: 'schoolStudents',
        to: '/school/students/guardians',
        icon: Users,
        titleKey: 'nav.schoolGuardians',
        fallbackTitle: 'Guardians',
        keywords: ['guardian', 'parent', 'contact'],
        permissions: ['school.students.view'],
      },
      {
        id: 'school-student-transfers',
        sectionId: 'schoolStudents',
        to: '/school/students/transfers',
        icon: ArrowLeftRight,
        titleKey: 'nav.schoolStudentTransfers',
        fallbackTitle: 'Transfers & Withdrawals',
        keywords: ['transfer', 'withdrawal', 'leaving'],
        permissions: ['school.students.view'],
      },
      {
        id: 'school-student-documents',
        sectionId: 'schoolStudents',
        to: '/school/students/documents',
        icon: Files,
        titleKey: 'nav.schoolStudentDocuments',
        fallbackTitle: 'Student Documents',
        keywords: ['documents', 'certificates', 'id copies'],
        permissions: ['school.students.view'],
      },
    ],
  },
  {
    id: 'schoolAttendance',
    icon: ClipboardList,
    titleKey: 'nav.schoolAttendanceSection',
    fallbackTitle: 'Attendance',
    rootTo: '/school/attendance',
    keywords: ['attendance', 'absence', 'present', 'late'],
    permissions: ['school.attendance.view'],
    items: [
      {
        id: 'school-attendance-daily',
        sectionId: 'schoolAttendance',
        to: '/school/attendance',
        icon: ClipboardList,
        titleKey: 'nav.schoolAttendanceDaily',
        fallbackTitle: 'Daily Attendance',
        keywords: ['attendance', 'mark', 'register', 'roll call'],
        permissions: ['school.attendance.view'],
      },
      {
        id: 'school-attendance-staff',
        sectionId: 'schoolAttendance',
        to: '/school/attendance/staff',
        icon: Clock,
        titleKey: 'nav.schoolAttendanceStaff',
        fallbackTitle: 'Staff Attendance',
        keywords: ['staff attendance', 'teacher', 'check in'],
        permissions: ['school.attendance.view'],
      },
      {
        id: 'school-attendance-exceptions',
        sectionId: 'schoolAttendance',
        to: '/school/attendance/exceptions',
        icon: FileQuestion,
        titleKey: 'nav.schoolAttendanceExceptions',
        fallbackTitle: 'Absence Requests',
        keywords: ['excused', 'exception', 'leave', 'absence reason'],
        permissions: ['school.attendance.view'],
      },
      {
        id: 'school-attendance-analytics',
        sectionId: 'schoolAttendance',
        to: '/school/attendance/analytics',
        icon: ChartSpline,
        titleKey: 'nav.schoolAttendanceAnalytics',
        fallbackTitle: 'Attendance Analytics',
        keywords: ['analytics', 'trend', 'rate', 'chronic absence'],
        permissions: ['school.attendance.view'],
      },
    ],
  },
  {
    id: 'schoolAcademics',
    icon: LayoutGrid,
    titleKey: 'nav.schoolAcademicsSection',
    fallbackTitle: 'Academics',
    rootTo: '/school/academics/timetable',
    keywords: ['academics', 'timetable', 'schedule', 'lessons'],
    permissions: ['school.academics.view'],
    items: [
      {
        id: 'school-timetable',
        sectionId: 'schoolAcademics',
        to: '/school/academics/timetable',
        icon: LayoutGrid,
        titleKey: 'nav.schoolTimetable',
        fallbackTitle: 'Class Timetable',
        keywords: ['timetable', 'schedule', 'periods', 'weekly'],
        permissions: ['school.academics.view'],
      },
      {
        id: 'school-teacher-timetable',
        sectionId: 'schoolAcademics',
        to: '/school/academics/teacher-timetable',
        icon: Presentation,
        titleKey: 'nav.schoolTeacherTimetable',
        fallbackTitle: 'Teacher Timetable',
        keywords: ['teacher timetable', 'load', 'periods'],
        permissions: ['school.academics.view'],
      },
      {
        id: 'school-room-timetable',
        sectionId: 'schoolAcademics',
        to: '/school/academics/room-timetable',
        icon: DoorOpen,
        titleKey: 'nav.schoolRoomTimetable',
        fallbackTitle: 'Room Timetable',
        keywords: ['room timetable', 'booking', 'occupancy'],
        permissions: ['school.academics.view'],
      },
      {
        id: 'school-substitutions',
        sectionId: 'schoolAcademics',
        to: '/school/academics/substitutions',
        icon: Repeat,
        titleKey: 'nav.schoolSubstitutions',
        fallbackTitle: 'Substitutions',
        keywords: ['substitution', 'cover', 'relief teacher'],
        permissions: ['school.academics.manage'],
      },
      {
        id: 'school-assessments',
        sectionId: 'schoolAcademics',
        to: '/school/academics/assessments',
        icon: NotebookPen,
        titleKey: 'nav.schoolAssessments',
        fallbackTitle: 'Assignments & Quizzes',
        keywords: ['assignment', 'quiz', 'homework', 'assessment'],
        permissions: ['school.academics.view'],
      },
    ],
  },
  {
    id: 'schoolExams',
    icon: ScrollText,
    titleKey: 'nav.schoolExamsSection',
    fallbackTitle: 'Exams & Grades',
    rootTo: '/school/exams',
    keywords: ['exams', 'grades', 'results', 'report cards'],
    permissions: ['school.exams.manage', 'school.grades.enter'],
    items: [
      {
        id: 'school-exams',
        sectionId: 'schoolExams',
        to: '/school/exams',
        icon: ScrollText,
        titleKey: 'nav.schoolExams',
        fallbackTitle: 'Exams',
        keywords: ['exam', 'midterm', 'final', 'schedule'],
        permissions: ['school.exams.manage'],
      },
      {
        id: 'school-grade-entry',
        sectionId: 'schoolExams',
        to: '/school/exams/grade-entry',
        icon: ClipboardPen,
        titleKey: 'nav.schoolGradeEntry',
        fallbackTitle: 'Grade Entry',
        keywords: ['grade entry', 'marks', 'score sheet'],
        permissions: ['school.grades.enter'],
      },
      {
        id: 'school-report-cards',
        sectionId: 'schoolExams',
        to: '/school/exams/report-cards',
        icon: FileBarChart,
        titleKey: 'nav.schoolReportCards',
        fallbackTitle: 'Report Cards',
        keywords: ['report card', 'transcript', 'gpa'],
        permissions: ['school.grades.enter', 'school.grades.publish'],
      },
      {
        id: 'school-results',
        sectionId: 'schoolExams',
        to: '/school/exams/results',
        icon: Megaphone,
        titleKey: 'nav.schoolResults',
        fallbackTitle: 'Publish Results',
        keywords: ['publish', 'results', 'release'],
        permissions: ['school.grades.publish'],
      },
      {
        id: 'school-promotion',
        sectionId: 'schoolExams',
        to: '/school/exams/promotion',
        icon: TrendingUp,
        titleKey: 'nav.schoolPromotion',
        fallbackTitle: 'Promotion Decisions',
        keywords: ['promotion', 'retention', 'next grade'],
        permissions: ['school.grades.publish'],
      },
    ],
  },
  {
    id: 'schoolFinance',
    icon: Landmark,
    titleKey: 'nav.schoolFinanceSection',
    fallbackTitle: 'School Finance',
    rootTo: '/school/finance',
    keywords: ['fees', 'invoices', 'payments', 'collections'],
    permissions: ['school.finance.view'],
    items: [
      {
        id: 'school-finance-dashboard',
        sectionId: 'schoolFinance',
        to: '/school/finance',
        icon: Landmark,
        titleKey: 'nav.schoolFinanceDashboard',
        fallbackTitle: 'Fee Dashboard',
        keywords: ['fee dashboard', 'collection', 'revenue'],
        permissions: ['school.finance.view'],
      },
      {
        id: 'school-fee-structures',
        sectionId: 'schoolFinance',
        to: '/school/finance/fee-structures',
        icon: Tags,
        titleKey: 'nav.schoolFeeStructures',
        fallbackTitle: 'Fee Structures',
        keywords: ['fee structure', 'tuition plan', 'categories'],
        permissions: ['school.finance.view'],
      },
      {
        id: 'school-invoices',
        sectionId: 'schoolFinance',
        to: '/school/finance/invoices',
        icon: ReceiptText,
        titleKey: 'nav.schoolInvoices',
        fallbackTitle: 'Student Invoices',
        keywords: ['invoice', 'bill', 'statement'],
        permissions: ['school.finance.view'],
      },
      {
        id: 'school-payments',
        sectionId: 'schoolFinance',
        to: '/school/finance/payments',
        icon: HandCoins,
        titleKey: 'nav.schoolPayments',
        fallbackTitle: 'Payments & Receipts',
        keywords: ['payment', 'receipt', 'collection', 'cash'],
        permissions: ['school.finance.view'],
      },
      {
        id: 'school-scholarships',
        sectionId: 'schoolFinance',
        to: '/school/finance/scholarships',
        icon: Gift,
        titleKey: 'nav.schoolScholarships',
        fallbackTitle: 'Scholarships',
        keywords: ['scholarship', 'sponsor', 'aid'],
        permissions: ['school.finance.view'],
      },
      {
        id: 'school-discounts',
        sectionId: 'schoolFinance',
        to: '/school/finance/discounts',
        icon: Percent,
        titleKey: 'nav.schoolDiscounts',
        fallbackTitle: 'Discounts & Penalties',
        keywords: ['discount', 'sibling', 'late fee', 'penalty'],
        permissions: ['school.finance.view'],
      },
      {
        id: 'school-refunds',
        sectionId: 'schoolFinance',
        to: '/school/finance/refunds',
        icon: Undo2,
        titleKey: 'nav.schoolRefunds',
        fallbackTitle: 'Refunds',
        keywords: ['refund', 'credit', 'reversal'],
        permissions: ['school.finance.view'],
      },
      {
        id: 'school-finance-reports',
        sectionId: 'schoolFinance',
        to: '/school/finance/reports',
        icon: ChartBar,
        titleKey: 'nav.schoolFinanceReports',
        fallbackTitle: 'Fee Reports',
        keywords: ['aging', 'outstanding', 'collection report'],
        permissions: ['school.finance.view'],
      },
    ],
  },
  {
    id: 'schoolHr',
    icon: UsersRound,
    titleKey: 'nav.schoolHrSection',
    fallbackTitle: 'School Staff',
    rootTo: '/school/hr',
    keywords: ['staff', 'teachers', 'contracts', 'payroll'],
    permissions: ['school.hr.view'],
    items: [
      {
        id: 'school-staff',
        sectionId: 'schoolHr',
        to: '/school/hr',
        icon: UsersRound,
        titleKey: 'nav.schoolStaff',
        fallbackTitle: 'Staff & Teachers',
        keywords: ['staff', 'teacher', 'employee', 'directory'],
        permissions: ['school.hr.view'],
      },
      {
        id: 'school-assignments',
        sectionId: 'schoolHr',
        to: '/school/hr/assignments',
        icon: Network,
        titleKey: 'nav.schoolAssignments',
        fallbackTitle: 'Teaching Assignments',
        keywords: ['assignment', 'subject', 'class teacher', 'load'],
        permissions: ['school.hr.view'],
      },
      {
        id: 'school-contracts',
        sectionId: 'schoolHr',
        to: '/school/hr/contracts',
        icon: ScrollText,
        titleKey: 'nav.schoolContracts',
        fallbackTitle: 'Contracts',
        keywords: ['contract', 'probation', 'renewal'],
        permissions: ['school.hr.view'],
      },
      {
        id: 'school-leave',
        sectionId: 'schoolHr',
        to: '/school/hr/leave',
        icon: CalendarClock,
        titleKey: 'nav.schoolLeave',
        fallbackTitle: 'Leave Requests',
        keywords: ['leave', 'absence', 'approval'],
        permissions: ['school.hr.view'],
      },
      {
        id: 'school-payroll',
        sectionId: 'schoolHr',
        to: '/school/hr/payroll',
        icon: Wallet,
        titleKey: 'nav.schoolPayroll',
        fallbackTitle: 'Payroll Overview',
        keywords: ['payroll', 'salary', 'net pay'],
        permissions: ['school.hr.view'],
      },
    ],
  },
  {
    id: 'schoolInventory',
    icon: Boxes,
    titleKey: 'nav.schoolInventorySection',
    fallbackTitle: 'School Inventory',
    rootTo: '/school/inventory',
    keywords: ['books', 'uniforms', 'stationery', 'assets'],
    permissions: ['school.inventory.view'],
    items: [
      {
        id: 'school-stock-issues',
        sectionId: 'schoolInventory',
        to: '/school/inventory',
        icon: PackageCheck,
        titleKey: 'nav.schoolStockIssues',
        fallbackTitle: 'Stock Issues',
        keywords: ['issue', 'uniform', 'books', 'stationery'],
        permissions: ['school.inventory.view'],
      },
      {
        id: 'school-item-usage',
        sectionId: 'schoolInventory',
        to: '/school/inventory/usage',
        icon: Boxes,
        titleKey: 'nav.schoolItemUsage',
        fallbackTitle: 'Item Usage',
        keywords: ['usage', 'consumption', 'damaged', 'lost'],
        permissions: ['school.inventory.view'],
      },
      {
        id: 'school-assets',
        sectionId: 'schoolInventory',
        to: '/school/inventory/assets',
        icon: Monitor,
        titleKey: 'nav.schoolAssets',
        fallbackTitle: 'Asset Register',
        keywords: ['asset', 'equipment', 'lab', 'projector'],
        permissions: ['school.inventory.view'],
      },
      {
        id: 'school-purchase-requests',
        sectionId: 'schoolInventory',
        to: '/school/inventory/requests',
        icon: ShoppingCart,
        titleKey: 'nav.schoolPurchaseRequests',
        fallbackTitle: 'Purchase Requests',
        keywords: ['purchase request', 'requisition', 'procurement'],
        permissions: ['school.inventory.view'],
      },
    ],
  },
  {
    id: 'schoolCrm',
    icon: MessagesSquare,
    titleKey: 'nav.schoolCrmSection',
    fallbackTitle: 'Communication',
    rootTo: '/school/crm',
    keywords: ['communication', 'parents', 'announcements', 'tickets'],
    permissions: ['school.crm.view'],
    items: [
      {
        id: 'school-messages',
        sectionId: 'schoolCrm',
        to: '/school/crm',
        icon: MessagesSquare,
        titleKey: 'nav.schoolMessages',
        fallbackTitle: 'Communication Log',
        keywords: ['message', 'sms', 'email', 'whatsapp', 'log'],
        permissions: ['school.crm.view'],
      },
      {
        id: 'school-announcements',
        sectionId: 'schoolCrm',
        to: '/school/crm/announcements',
        icon: Megaphone,
        titleKey: 'nav.schoolAnnouncements',
        fallbackTitle: 'Announcements',
        keywords: ['announcement', 'broadcast', 'notice'],
        permissions: ['school.crm.view'],
      },
      {
        id: 'school-campaigns',
        sectionId: 'schoolCrm',
        to: '/school/crm/campaigns',
        icon: Send,
        titleKey: 'nav.schoolCampaigns',
        fallbackTitle: 'Campaigns',
        keywords: ['campaign', 'outreach', 'marketing'],
        permissions: ['school.crm.view'],
      },
      {
        id: 'school-templates',
        sectionId: 'schoolCrm',
        to: '/school/crm/templates',
        icon: FileText,
        titleKey: 'nav.schoolTemplates',
        fallbackTitle: 'Message Templates',
        keywords: ['template', 'sms template', 'email template'],
        permissions: ['school.crm.view'],
      },
      {
        id: 'school-tickets',
        sectionId: 'schoolCrm',
        to: '/school/crm/tickets',
        icon: LifeBuoy,
        titleKey: 'nav.schoolTickets',
        fallbackTitle: 'Support Tickets',
        keywords: ['ticket', 'complaint', 'support', 'issue'],
        permissions: ['school.crm.view'],
      },
      {
        id: 'school-automation',
        sectionId: 'schoolCrm',
        to: '/school/crm/automation',
        icon: PlugZap,
        titleKey: 'nav.schoolAutomation',
        fallbackTitle: 'Automation Rules',
        keywords: ['automation', 'trigger', 'reminder', 'alert'],
        permissions: ['school.crm.view'],
      },
    ],
  },
  {
    id: 'schoolServices',
    icon: Bus,
    titleKey: 'nav.schoolServicesSection',
    fallbackTitle: 'Student Services',
    rootTo: '/school/transport',
    keywords: ['transport', 'library', 'health', 'discipline'],
    permissions: ['school.transport.manage', 'school.library.manage', 'school.health.manage', 'school.discipline.manage'],
    items: [
      {
        id: 'school-transport-routes',
        sectionId: 'schoolServices',
        to: '/school/transport',
        icon: Bus,
        titleKey: 'nav.schoolTransportRoutes',
        fallbackTitle: 'Routes & Stops',
        keywords: ['route', 'stop', 'bus route', 'transport'],
        permissions: ['school.transport.manage'],
      },
      {
        id: 'school-buses',
        sectionId: 'schoolServices',
        to: '/school/transport/buses',
        icon: Truck,
        titleKey: 'nav.schoolBuses',
        fallbackTitle: 'Buses & Drivers',
        keywords: ['bus', 'driver', 'vehicle', 'fleet'],
        permissions: ['school.transport.manage'],
      },
      {
        id: 'school-transport-assignments',
        sectionId: 'schoolServices',
        to: '/school/transport/assignments',
        icon: MapPinned,
        titleKey: 'nav.schoolTransportAssignments',
        fallbackTitle: 'Transport Assignments',
        keywords: ['transport assignment', 'seat', 'boarding'],
        permissions: ['school.transport.manage'],
      },
      {
        id: 'school-library',
        sectionId: 'schoolServices',
        to: '/school/library',
        icon: Library,
        titleKey: 'nav.schoolLibrary',
        fallbackTitle: 'Library Catalog',
        keywords: ['library', 'book', 'catalog', 'isbn'],
        permissions: ['school.library.manage'],
      },
      {
        id: 'school-library-issues',
        sectionId: 'schoolServices',
        to: '/school/library/issues',
        icon: BookOpenCheck,
        titleKey: 'nav.schoolLibraryIssues',
        fallbackTitle: 'Issue & Return',
        keywords: ['issue', 'return', 'borrow', 'late fee'],
        permissions: ['school.library.manage'],
      },
      {
        id: 'school-health',
        sectionId: 'schoolServices',
        to: '/school/health',
        icon: Stethoscope,
        titleKey: 'nav.schoolHealth',
        fallbackTitle: 'Health & Clinic',
        keywords: ['health', 'nurse', 'clinic', 'medical'],
        permissions: ['school.health.manage'],
      },
      {
        id: 'school-discipline',
        sectionId: 'schoolServices',
        to: '/school/discipline',
        icon: ShieldAlert,
        titleKey: 'nav.schoolDiscipline',
        fallbackTitle: 'Discipline & Behavior',
        keywords: ['discipline', 'behavior', 'incident', 'reward'],
        permissions: ['school.discipline.manage'],
      },
    ],
  },
  {
    id: 'schoolReports',
    icon: ChartBar,
    titleKey: 'nav.schoolReportsSection',
    fallbackTitle: 'School Reports',
    rootTo: '/school/reports',
    keywords: ['reports', 'analytics', 'insights', 'dashboards'],
    permissions: ['school.reports.view'],
    items: [
      {
        id: 'school-reports',
        sectionId: 'schoolReports',
        to: '/school/reports',
        icon: ChartBar,
        titleKey: 'nav.schoolReports',
        fallbackTitle: 'Performance',
        keywords: ['performance', 'school report', 'kpi'],
        permissions: ['school.reports.view'],
      },
      {
        id: 'school-reports-admissions',
        sectionId: 'schoolReports',
        to: '/school/reports/admissions',
        icon: FolderKanban,
        titleKey: 'nav.schoolReportsAdmissions',
        fallbackTitle: 'Admissions Funnel',
        keywords: ['funnel', 'conversion', 'source'],
        permissions: ['school.reports.view'],
      },
      {
        id: 'school-reports-academics',
        sectionId: 'schoolReports',
        to: '/school/reports/academics',
        icon: Award,
        titleKey: 'nav.schoolReportsAcademics',
        fallbackTitle: 'Academic Analytics',
        keywords: ['grade distribution', 'subject average', 'progression'],
        permissions: ['school.reports.view'],
      },
      {
        id: 'school-reports-operations',
        sectionId: 'schoolReports',
        to: '/school/reports/operations',
        icon: ChartSpline,
        titleKey: 'nav.schoolReportsOperations',
        fallbackTitle: 'Operations Analytics',
        keywords: ['inventory usage', 'communication', 'staff load'],
        permissions: ['school.reports.view'],
      },
      {
        id: 'school-settings',
        sectionId: 'schoolReports',
        to: '/school/settings',
        icon: Settings2,
        titleKey: 'nav.schoolSettings',
        fallbackTitle: 'School Settings',
        keywords: ['settings', 'modules', 'notification rules', 'policies'],
        permissions: ['school.settings.manage'],
      },
      {
        id: 'school-onboarding',
        sectionId: 'schoolReports',
        to: '/school/onboarding',
        icon: SlidersHorizontal,
        titleKey: 'nav.schoolOnboarding',
        fallbackTitle: 'Setup Wizard',
        keywords: ['onboarding', 'wizard', 'getting started'],
        permissions: ['school.settings.manage'],
      },
    ],
  },
]

export const flatAppNavItems = [
  dashboardNavItem,
  ...appNavSections.flatMap((section) => section.items),
]

export function isAppPathActive(pathname: string, to: AppNavRouteTo) {
  return pathname === to || pathname.startsWith(`${to}/`)
}

export function getAppNavSection(sectionId: AppNavSectionId) {
  if (sectionId === 'overview') {
    return undefined
  }

  return appNavSections.find((section) => section.id === sectionId)
}

export function findActiveNavItem(pathname: string) {
  const rankedItems = [...flatAppNavItems].sort(
    (left, right) => right.to.length - left.to.length,
  )

  return rankedItems.find((item) => isAppPathActive(pathname, item.to))
}

export function getAppNavContext(pathname: string) {
  const activeItem = findActiveNavItem(pathname) ?? dashboardNavItem
  const activeSection =
    activeItem.sectionId === 'overview'
      ? undefined
      : getAppNavSection(activeItem.sectionId)

  return {
    activeItem,
    activeSection,
  }
}

// Re-export shim. The totals calculator moved to
// `#/server/pricing/document-totals` so retail POS sales and restaurant orders
// share one implementation. Restaurant imports keep working unchanged; do not
// add logic here.
export {
  computeLineTotal,
  computeOrderTotals,
} from '#/server/pricing/document-totals'
export type {
  OrderTotals,
  TotalsCharge,
  TotalsChargeKind,
  TotalsDiscount,
  TotalsItem,
} from '#/server/pricing/document-totals'

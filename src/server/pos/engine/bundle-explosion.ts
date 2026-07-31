// Bundle / kit explosion — pure, no I/O, browser-safe.
//
// Correctness note that drives the whole design: a BUNDLE or KIT product holds
// no stock of its own. `postMovement` must issue the COMPONENTS, never the
// bundle SKU, or inventory silently drifts. The parent line survives only as a
// priced display header.
//
// Two component types, from `BundleComponent.componentType`:
//   * KIT_STATIC   — the kit carries the price; components are issued at zero
//                    value purely to move stock.
//   * BUNDLE_PRICED — the bundle price is allocated across components pro-rata
//                    by list price, so per-component revenue and margin are
//                    meaningful.
import { dec } from '#/lib/money/decimal'
import { distributeRemainder } from '#/server/pricing/rounding'

export type BundleComponentType = 'KIT_STATIC' | 'BUNDLE_PRICED'

export interface BundleComponentDef {
  componentProductId: string
  variantId: string | null
  // Per one unit of the bundle.
  quantity: string
  uomId: string
  isOptional: boolean
  listPrice: string | null
}

export interface BundleDefinition {
  bundleProductId: string
  componentType: BundleComponentType
  components: ReadonlyArray<BundleComponentDef>
}

export interface ExplodableLine {
  lineId: string
  productId: string
  variantId?: string | null
  quantity: string
  unitPrice: string
  uomId: string
}

export interface ExplodedLine {
  lineId: string
  parentLineId: string | null
  productId: string
  variantId: string | null
  uomId: string
  quantity: string
  unitPrice: string
  lineNet: string
  isBundleComponent: boolean
  bundleProductId: string | null
  // Only components carry stock; the parent is a display header.
  issuesStock: boolean
}

export interface BundleExplosion {
  parent: ExplodedLine
  components: Array<ExplodedLine>
}

// Split a bundle's selling price across its components by list price. Falls back
// to an even split when no component carries a list price, so revenue is never
// stranded on the parent.
export function allocateBundlePrice(
  bundlePrice: string,
  components: ReadonlyArray<BundleComponentDef>,
  precision = 2,
): Array<{ componentProductId: string; amount: string }> {
  const included = components.filter((component) => !component.isOptional)
  const target = included.length > 0 ? included : components
  if (target.length === 0) {
    return []
  }

  const shares = distributeRemainder(
    bundlePrice,
    target.map((component, index) => ({
      // Component product ids can legitimately repeat inside one bundle, so key
      // on the index to keep the allocation one-to-one.
      key: String(index),
      weight: dec(component.listPrice ?? 0).times(dec(component.quantity)),
    })),
    precision,
  )

  return shares.map((share, index) => ({
    componentProductId: target[index].componentProductId,
    amount: share.amount,
  }))
}

export function explodeBundle(
  line: ExplodableLine,
  definition: BundleDefinition,
  precision = 2,
): BundleExplosion {
  const bundleQty = dec(line.quantity)
  const lineNet = bundleQty.times(dec(line.unitPrice))
  const priced = definition.componentType === 'BUNDLE_PRICED'

  const allocation = priced
    ? allocateBundlePrice(lineNet.toString(), definition.components, precision)
    : []

  const components = definition.components.map((component, index) => {
    const componentQty = bundleQty.times(dec(component.quantity))
    const allocated = priced ? dec(allocation[index]?.amount ?? 0) : dec(0)
    const unitPrice =
      priced && componentQty.greaterThan(0)
        ? allocated.dividedBy(componentQty)
        : dec(0)

    return {
      lineId: `${line.lineId}:c${index}`,
      parentLineId: line.lineId,
      productId: component.componentProductId,
      variantId: component.variantId,
      uomId: component.uomId,
      quantity: componentQty.toString(),
      unitPrice: unitPrice.toString(),
      lineNet: allocated.toString(),
      isBundleComponent: true,
      bundleProductId: definition.bundleProductId,
      issuesStock: true,
    } satisfies ExplodedLine
  })

  const parent: ExplodedLine = {
    lineId: line.lineId,
    parentLineId: null,
    productId: line.productId,
    variantId: line.variantId ?? null,
    uomId: line.uomId,
    quantity: line.quantity,
    // KIT_STATIC keeps the money on the parent; BUNDLE_PRICED moves it down to
    // the components, so the parent must not double-count it.
    unitPrice: priced ? '0' : line.unitPrice,
    lineNet: priced ? '0' : lineNet.toString(),
    isBundleComponent: false,
    bundleProductId: definition.bundleProductId,
    issuesStock: false,
  }

  return { parent, components }
}

// The flat list a checkout writes: the parent plus every component, in order.
export function flattenExplosion(
  explosion: BundleExplosion,
): Array<ExplodedLine> {
  return [explosion.parent, ...explosion.components]
}

// Lines that must be passed to `postMovement`. Bundles contribute their
// components; everything else contributes itself.
export function stockIssuingLines(
  lines: ReadonlyArray<ExplodedLine>,
): Array<ExplodedLine> {
  return lines.filter((line) => line.issuesStock)
}

// Re-export shim. Gift cards moved to `#/server/pricing/gift-card-service` so
// retail POS checkout can redeem inside its own transaction
// (`redeemGiftCardInTx`) while restaurant orders keep the standalone flow.
// Restaurant imports work unchanged; do not add logic here.
export {
  assertRedeemableCard,
  getGiftCard,
  issueGiftCard,
  listGiftCards,
  redeemGiftCard,
  redeemGiftCardInTx,
  reloadGiftCard,
} from '#/server/pricing/gift-card-service'
export type {
  RedeemGiftCardInput,
  RedeemGiftCardResult,
} from '#/server/pricing/gift-card-service'

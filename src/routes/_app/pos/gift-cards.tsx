import { createFileRoute } from '@tanstack/react-router'
import { PosGiftCardsWorkspace } from '#/features/pos/gift-cards/gift-cards-workspace'

export const Route = createFileRoute('/_app/pos/gift-cards')({
  component: PosGiftCardsPage,
})

function PosGiftCardsPage() {
  return <PosGiftCardsWorkspace />
}

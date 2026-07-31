import { createFileRoute } from '@tanstack/react-router'
import { PosPromotionsWorkspace } from '#/features/pos/promotions/promotions-workspace'

export const Route = createFileRoute('/_app/pos/promotions')({
  component: PosPromotionsPage,
})

function PosPromotionsPage() {
  return <PosPromotionsWorkspace />
}

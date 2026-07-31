import { createFileRoute } from '@tanstack/react-router'
import { PosOrdersWorkspace } from '#/features/pos/orders/orders-workspace'

export const Route = createFileRoute('/_app/pos/orders')({
  component: PosOrdersPage,
})

function PosOrdersPage() {
  return <PosOrdersWorkspace />
}

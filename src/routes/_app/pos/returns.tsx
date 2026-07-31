import { createFileRoute } from '@tanstack/react-router'
import { PosReturnsWorkspace } from '#/features/pos/returns/returns-workspace'

export const Route = createFileRoute('/_app/pos/returns')({
  component: PosReturnsPage,
})

function PosReturnsPage() {
  return <PosReturnsWorkspace />
}

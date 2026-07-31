import { createFileRoute } from '@tanstack/react-router'
import { PosRegistersWorkspace } from '#/features/pos/registers/registers-workspace'

export const Route = createFileRoute('/_app/pos/registers')({
  component: PosRegistersPage,
})

function PosRegistersPage() {
  return <PosRegistersWorkspace />
}

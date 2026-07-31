import { createFileRoute } from '@tanstack/react-router'
import { PosSessionsWorkspace } from '#/features/pos/sessions/sessions-workspace'

export const Route = createFileRoute('/_app/pos/sessions')({
  component: PosSessionsPage,
})

function PosSessionsPage() {
  return <PosSessionsWorkspace />
}

import { createFileRoute } from '@tanstack/react-router'
import { TransportAssignmentsScreen } from '#/features/school/services-workspaces'

export const Route = createFileRoute('/_app/school/transport/assignments')({
  component: TransportAssignmentsPage,
})

function TransportAssignmentsPage() {
  return <TransportAssignmentsScreen />
}

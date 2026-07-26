import { createFileRoute } from '@tanstack/react-router'
import { TransportRoutesScreen } from '#/features/school/services-workspaces'

export const Route = createFileRoute('/_app/school/transport/')({
  component: TransportRoutesPage,
})

function TransportRoutesPage() {
  return <TransportRoutesScreen />
}

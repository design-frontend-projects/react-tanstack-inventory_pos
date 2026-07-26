import { createFileRoute } from '@tanstack/react-router'
import { BusesScreen } from '#/features/school/services-workspaces'

export const Route = createFileRoute('/_app/school/transport/buses')({
  component: BusesPage,
})

function BusesPage() {
  return <BusesScreen />
}

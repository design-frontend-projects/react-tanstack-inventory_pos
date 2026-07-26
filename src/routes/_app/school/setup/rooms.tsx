import { createFileRoute } from '@tanstack/react-router'
import { RoomsScreen } from '#/features/school/setup-workspaces'

export const Route = createFileRoute('/_app/school/setup/rooms')({
  component: RoomsPage,
})

function RoomsPage() {
  return <RoomsScreen />
}

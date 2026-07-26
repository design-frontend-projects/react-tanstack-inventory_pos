import { createFileRoute } from '@tanstack/react-router'
import { DisciplineScreen } from '#/features/school/services-workspaces'

export const Route = createFileRoute('/_app/school/discipline')({
  component: DisciplinePage,
})

function DisciplinePage() {
  return <DisciplineScreen />
}

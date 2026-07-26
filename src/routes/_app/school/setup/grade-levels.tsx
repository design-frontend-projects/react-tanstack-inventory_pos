import { createFileRoute } from '@tanstack/react-router'
import { GradeLevelsScreen } from '#/features/school/setup-workspaces'

export const Route = createFileRoute('/_app/school/setup/grade-levels')({
  component: GradeLevelsPage,
})

function GradeLevelsPage() {
  return <GradeLevelsScreen />
}

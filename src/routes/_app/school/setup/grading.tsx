import { createFileRoute } from '@tanstack/react-router'
import { GradingScreen } from '#/features/school/setup-workspaces'

export const Route = createFileRoute('/_app/school/setup/grading')({
  component: GradingPage,
})

function GradingPage() {
  return <GradingScreen />
}

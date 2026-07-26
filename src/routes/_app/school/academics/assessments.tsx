import { createFileRoute } from '@tanstack/react-router'
import { AssessmentsScreen } from '#/features/school/academics-workspaces'

export const Route = createFileRoute('/_app/school/academics/assessments')({
  component: AssessmentsPage,
})

function AssessmentsPage() {
  return <AssessmentsScreen />
}

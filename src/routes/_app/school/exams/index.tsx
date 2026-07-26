import { createFileRoute } from '@tanstack/react-router'
import { ExamsScreen } from '#/features/school/exam-workspaces'

export const Route = createFileRoute('/_app/school/exams/')({
  component: ExamsPage,
})

function ExamsPage() {
  return <ExamsScreen />
}

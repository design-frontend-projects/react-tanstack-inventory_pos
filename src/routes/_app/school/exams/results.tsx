import { createFileRoute } from '@tanstack/react-router'
import { ExamResultsScreen } from '#/features/school/exam-workspaces'

export const Route = createFileRoute('/_app/school/exams/results')({
  component: ExamResultsPage,
})

function ExamResultsPage() {
  return <ExamResultsScreen />
}

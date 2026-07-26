import { createFileRoute } from '@tanstack/react-router'
import { GradeEntryScreen } from '#/features/school/exam-workspaces'

export const Route = createFileRoute('/_app/school/exams/grade-entry')({
  component: GradeEntryPage,
})

function GradeEntryPage() {
  return <GradeEntryScreen />
}

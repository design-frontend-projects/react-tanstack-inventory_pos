import { createFileRoute } from '@tanstack/react-router'
import { ReportCardsScreen } from '#/features/school/exam-workspaces'

export const Route = createFileRoute('/_app/school/exams/report-cards')({
  component: ReportCardsPage,
})

function ReportCardsPage() {
  return <ReportCardsScreen />
}

import { createFileRoute } from '@tanstack/react-router'
import { PromotionScreen } from '#/features/school/exam-workspaces'

export const Route = createFileRoute('/_app/school/exams/promotion')({
  component: PromotionPage,
})

function PromotionPage() {
  return <PromotionScreen />
}

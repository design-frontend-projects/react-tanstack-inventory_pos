import { createFileRoute } from '@tanstack/react-router'
import { PromotionRulesScreen } from '#/features/school/setup-workspaces'

export const Route = createFileRoute('/_app/school/setup/promotion-rules')({
  component: PromotionRulesPage,
})

function PromotionRulesPage() {
  return <PromotionRulesScreen />
}

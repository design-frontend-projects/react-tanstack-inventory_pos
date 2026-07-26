import { createFileRoute } from '@tanstack/react-router'
import { DiscountRulesScreen } from '#/features/school/finance-workspaces'

export const Route = createFileRoute('/_app/school/finance/discounts')({
  component: DiscountRulesPage,
})

function DiscountRulesPage() {
  return <DiscountRulesScreen />
}

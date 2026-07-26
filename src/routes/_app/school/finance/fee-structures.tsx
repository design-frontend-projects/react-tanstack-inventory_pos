import { createFileRoute } from '@tanstack/react-router'
import { FeeStructuresScreen } from '#/features/school/finance-workspaces'

export const Route = createFileRoute('/_app/school/finance/fee-structures')({
  component: FeeStructuresPage,
})

function FeeStructuresPage() {
  return <FeeStructuresScreen />
}

import { createFileRoute } from '@tanstack/react-router'
import { ScholarshipsScreen } from '#/features/school/finance-workspaces'

export const Route = createFileRoute('/_app/school/finance/scholarships')({
  component: ScholarshipsPage,
})

function ScholarshipsPage() {
  return <ScholarshipsScreen />
}

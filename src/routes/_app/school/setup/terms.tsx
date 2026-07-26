import { createFileRoute } from '@tanstack/react-router'
import { TermsScreen } from '#/features/school/setup-workspaces'

export const Route = createFileRoute('/_app/school/setup/terms')({
  component: TermsPage,
})

function TermsPage() {
  return <TermsScreen />
}

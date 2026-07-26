import { createFileRoute } from '@tanstack/react-router'
import { LibraryIssuesScreen } from '#/features/school/services-workspaces'

export const Route = createFileRoute('/_app/school/library/issues')({
  component: LibraryIssuesPage,
})

function LibraryIssuesPage() {
  return <LibraryIssuesScreen />
}

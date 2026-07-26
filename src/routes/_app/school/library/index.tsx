import { createFileRoute } from '@tanstack/react-router'
import { LibraryBooksScreen } from '#/features/school/services-workspaces'

export const Route = createFileRoute('/_app/school/library/')({
  component: LibraryBooksPage,
})

function LibraryBooksPage() {
  return <LibraryBooksScreen />
}

import { createFileRoute } from '@tanstack/react-router'
import { SectionsScreen } from '#/features/school/setup-workspaces'

export const Route = createFileRoute('/_app/school/setup/sections')({
  component: SectionsPage,
})

function SectionsPage() {
  return <SectionsScreen />
}

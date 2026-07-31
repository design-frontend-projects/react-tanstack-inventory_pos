import { createFileRoute } from '@tanstack/react-router'
import { OrganizationWorkspace } from '#/features/lookups/organization-workspace'

export const Route = createFileRoute('/_app/settings/organization')({
  component: OrganizationPage,
})

function OrganizationPage() {
  return <OrganizationWorkspace />
}

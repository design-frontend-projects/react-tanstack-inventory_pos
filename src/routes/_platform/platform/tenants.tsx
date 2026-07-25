import { createFileRoute } from '@tanstack/react-router'
import { PlatformTenantsWorkspace } from '#/features/platform/tenants-workspace'

export const Route = createFileRoute('/_platform/platform/tenants')({
  component: PlatformTenantsPage,
})

function PlatformTenantsPage() {
  return <PlatformTenantsWorkspace />
}

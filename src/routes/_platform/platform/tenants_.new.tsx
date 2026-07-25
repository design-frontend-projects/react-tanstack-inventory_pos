import { createFileRoute } from '@tanstack/react-router'
import { PlatformTenantCreateWorkspace } from '#/features/platform/tenant-create-workspace'

export const Route = createFileRoute('/_platform/platform/tenants_/new')({
  component: PlatformTenantCreatePage,
})

function PlatformTenantCreatePage() {
  return <PlatformTenantCreateWorkspace />
}

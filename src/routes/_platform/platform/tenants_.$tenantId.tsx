import { createFileRoute } from '@tanstack/react-router'
import { PlatformTenantDetailWorkspace } from '#/features/platform/tenant-detail-workspace'

export const Route = createFileRoute('/_platform/platform/tenants_/$tenantId')({
  component: PlatformTenantDetailPage,
})

function PlatformTenantDetailPage() {
  const { tenantId } = Route.useParams()

  return <PlatformTenantDetailWorkspace tenantId={tenantId} />
}

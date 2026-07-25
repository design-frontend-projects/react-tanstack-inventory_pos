import { createFileRoute } from '@tanstack/react-router'
import { PlatformDashboardWorkspace } from '#/features/platform/dashboard-workspace'

export const Route = createFileRoute('/_platform/platform/dashboard')({
  component: PlatformDashboardPage,
})

function PlatformDashboardPage() {
  return <PlatformDashboardWorkspace />
}

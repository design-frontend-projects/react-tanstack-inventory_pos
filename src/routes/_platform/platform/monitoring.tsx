import { createFileRoute } from '@tanstack/react-router'
import { PlatformMonitoringWorkspace } from '#/features/platform/monitoring-workspace'

export const Route = createFileRoute('/_platform/platform/monitoring')({
  component: PlatformMonitoringPage,
})

function PlatformMonitoringPage() {
  return <PlatformMonitoringWorkspace />
}
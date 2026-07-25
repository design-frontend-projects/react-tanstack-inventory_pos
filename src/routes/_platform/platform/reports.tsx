import { createFileRoute } from '@tanstack/react-router'
import { PlatformReportsWorkspace } from '#/features/platform/reports-workspace'

export const Route = createFileRoute('/_platform/platform/reports')({
  component: PlatformReportsPage,
})

function PlatformReportsPage() {
  return <PlatformReportsWorkspace />
}
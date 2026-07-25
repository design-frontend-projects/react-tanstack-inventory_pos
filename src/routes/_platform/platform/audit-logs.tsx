import { createFileRoute } from '@tanstack/react-router'
import { PlatformAuditLogsWorkspace } from '#/features/platform/audit-logs-workspace'

export const Route = createFileRoute('/_platform/platform/audit-logs')({
  component: PlatformAuditLogsPage,
})

function PlatformAuditLogsPage() {
  return <PlatformAuditLogsWorkspace />
}
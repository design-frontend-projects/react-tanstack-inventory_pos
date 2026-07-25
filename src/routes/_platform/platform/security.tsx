import { createFileRoute } from '@tanstack/react-router'
import { PlatformSecurityWorkspace } from '#/features/platform/security-workspace'

export const Route = createFileRoute('/_platform/platform/security')({
  component: PlatformSecurityPage,
})

function PlatformSecurityPage() {
  return <PlatformSecurityWorkspace />
}
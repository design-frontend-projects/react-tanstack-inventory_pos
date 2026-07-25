import { createFileRoute } from '@tanstack/react-router'
import { PlatformSupportWorkspace } from '#/features/platform/support-workspace'

export const Route = createFileRoute('/_platform/platform/support')({
  component: PlatformSupportPage,
})

function PlatformSupportPage() {
  return <PlatformSupportWorkspace />
}
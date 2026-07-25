import { createFileRoute } from '@tanstack/react-router'
import { PlatformUsersWorkspace } from '#/features/platform/users-workspace'

export const Route = createFileRoute('/_platform/platform/users')({
  component: PlatformUsersPage,
})

function PlatformUsersPage() {
  return <PlatformUsersWorkspace />
}
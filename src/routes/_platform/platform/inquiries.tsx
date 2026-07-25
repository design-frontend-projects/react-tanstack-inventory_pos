import { createFileRoute } from '@tanstack/react-router'
import { PlatformInquiriesWorkspace } from '#/features/platform/inquiries-workspace'

export const Route = createFileRoute('/_platform/platform/inquiries')({
  component: PlatformInquiriesPage,
})

function PlatformInquiriesPage() {
  return <PlatformInquiriesWorkspace />
}
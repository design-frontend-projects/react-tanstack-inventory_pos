import * as React from 'react'
import { Outlet, createFileRoute, useNavigate } from '@tanstack/react-router'
import { PlatformShell } from '#/features/platform/platform-shell'
import { useSessionBootstrap } from '#/features/auth/use-session-bootstrap'

export const Route = createFileRoute('/_platform')({
  component: PlatformLayout,
})

// Layout gate for the Platform Administration tier. Unlike `/_app` this shell
// requires NO active tenant — platform staff may hold zero tenant memberships.
// Access requires an ACTIVE plat_users row (context.platform), computed
// server-side by the session bootstrap.
function PlatformLayout() {
  const navigate = useNavigate()
  const { isPending, isAuthenticated, context } = useSessionBootstrap()
  const isPlatformUser = Boolean(context?.platform)

  React.useEffect(() => {
    if (isPending) {
      return
    }

    if (!isAuthenticated) {
      void navigate({ to: '/sign-in' })
      return
    }

    if (context && !isPlatformUser) {
      void navigate({ to: '/dashboard' })
    }
  }, [context, isAuthenticated, isPending, isPlatformUser, navigate])

  if (isPending) {
    return <div className="min-h-[40vh] animate-pulse rounded-[1.5rem] border border-border/70 bg-card/60" />
  }

  if (!isAuthenticated || !isPlatformUser) {
    return null
  }

  return (
    <PlatformShell>
      <Outlet />
    </PlatformShell>
  )
}

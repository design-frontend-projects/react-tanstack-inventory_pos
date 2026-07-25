'use client'

import { useTranslation } from 'react-i18next'
import { ShieldAlert } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { useSessionBootstrap } from '#/features/auth/use-session-bootstrap'
import { usePlatTenantMutations } from '#/features/platform/use-plat-tenants'
import {
  getErrorMessage,
  notifyError,
  notifySuccess,
} from '#/lib/toast/toast-store'

// Sticky warning strip shown inside the tenant app shell while a platform user
// is impersonating a tenant. Exiting ends the audited session server-side and
// returns to the platform tenants screen.
export function ImpersonationBanner() {
  const { t } = useTranslation()
  const { context } = useSessionBootstrap()
  const { endImpersonation } = usePlatTenantMutations()
  const impersonation = context?.impersonation

  if (!impersonation) {
    return null
  }

  return (
    <div className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/40 bg-amber-500/15 px-4 py-2 text-sm text-amber-900 dark:text-amber-200 md:px-8">
      <span className="flex items-center gap-2 font-medium">
        <ShieldAlert className="size-4 shrink-0" />
        {t('platform.impersonating', 'Impersonating tenant')}:{' '}
        <strong>{impersonation.tenantName}</strong>
      </span>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="border-amber-500/50 bg-transparent hover:bg-amber-500/20"
        disabled={endImpersonation.isPending}
        onClick={() => {
          endImpersonation.mutate(
            { tenantId: impersonation.tenantId },
            {
              onSuccess: () => notifySuccess('Impersonation ended.'),
              onError: (error) => notifyError(getErrorMessage(error)),
            },
          )
        }}
      >
        {t('platform.exitImpersonation', 'Exit impersonation')}
      </Button>
    </div>
  )
}

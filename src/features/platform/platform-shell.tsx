'use client'

import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import { ArrowLeftRight, ChevronDown, LogOut } from 'lucide-react'
import { Avatar, AvatarFallback } from '#/components/ui/avatar'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from '#/components/ui/sidebar'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '#/components/ui/collapsible'
import { LanguageSwitcher } from '#/components/layout/language-switcher'
import { ThemeToggle } from '#/components/layout/theme-toggle'
import { signOut } from '#/features/auth/browser-auth'
import { useLayoutStore } from '#/features/layout/layout-store'
import { usePlatformAccess } from '#/features/platform/use-platform-access'
import {
  findActivePlatformNavItem,
  isPlatformPathActive,
  platformDashboardNavItem,
  platformNavSections,
} from '#/features/platform/platform-nav'

// Dedicated shell for the Platform Administration tier. Mirrors the tenant
// AppShell (same sidebar primitives, RTL handling, header controls) but drives
// navigation from the static platform catalog filtered by platform permissions
// — platform users may hold zero tenant memberships.
export function PlatformShell({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user, platform, canPlatform, memberships } = usePlatformAccess()
  const direction = useLayoutStore((state) => state.direction)
  const sidebarOpen = useLayoutStore((state) => state.sidebarOpen)
  const setSidebarOpen = useLayoutStore((state) => state.setSidebarOpen)
  const sidebarOpenMobile = useLayoutStore((state) => state.sidebarOpenMobile)
  const setSidebarOpenMobile = useLayoutStore(
    (state) => state.setSidebarOpenMobile,
  )
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })

  const label = (fallbackTitle: string, titleKey?: string) =>
    titleKey ? t(titleKey, fallbackTitle) : fallbackTitle

  const sections = platformNavSections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => canPlatform(item.permissions)),
    }))
    .filter((section) => section.items.length > 0)
  const activeNav = findActivePlatformNavItem(pathname)
  const activeLabel = activeNav.item
    ? label(activeNav.item.fallbackTitle, activeNav.item.titleKey)
    : t('nav.platformAdmin', 'Platform Administration')
  const activeSectionLabel = activeNav.section
    ? label(activeNav.section.fallbackTitle, activeNav.section.titleKey)
    : t('nav.platformAdmin', 'Platform Administration')
  const sidebarSide = direction === 'rtl' ? 'right' : 'left'
  const hasWorkspaces = memberships.some(
    (membership) => membership.roleLabel !== 'Impersonation',
  )

  return (
    <SidebarProvider
      open={sidebarOpen}
      onOpenChange={setSidebarOpen}
      openMobile={sidebarOpenMobile}
      onOpenMobileChange={setSidebarOpenMobile}
    >
      <Sidebar
        side={sidebarSide}
        dir={direction}
        collapsible="icon"
        variant="inset"
        className="border-e-0 md:p-3"
      >
        <div className="ops-sidebar-shell flex size-full flex-col rounded-2xl border border-sidebar-border">
          <SidebarHeader className="gap-4 px-3 pt-3">
            <div className="rounded-xl border border-sidebar-border bg-sidebar-accent px-3 py-4">
              <p className="ops-kicker">
                {t('nav.platformAdmin', 'Platform Administration')}
              </p>
              <h1 className="mt-2 text-base font-semibold text-sidebar-foreground md:text-lg">
                {t('platform.shellTitle', 'SaaS Control Center')}
              </h1>
              <p className="mt-1 text-sm leading-6 text-sidebar-foreground/70">
                {t(
                  'platform.shellSubtitle',
                  'Tenants, subscriptions, modules, and operations.',
                )}
              </p>
            </div>
          </SidebarHeader>

          <SidebarContent className="px-2 pb-3">
            <div className="flex flex-col gap-1.5">
              <SidebarGroup className="pt-0">
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      asChild
                      size="lg"
                      isActive={isPlatformPathActive(
                        pathname,
                        platformDashboardNavItem.to,
                      )}
                      className="rounded-xl border border-transparent px-3 text-sidebar-foreground/90 hover:bg-sidebar-accent data-[active=true]:border-primary/20 data-[active=true]:bg-primary/10 data-[active=true]:text-primary"
                    >
                      <Link to={platformDashboardNavItem.to}>
                        <platformDashboardNavItem.icon />
                        <span>
                          {label(
                            platformDashboardNavItem.fallbackTitle,
                            platformDashboardNavItem.titleKey,
                          )}
                        </span>
                        <span className="ms-auto size-2 rounded-full bg-sidebar-primary" />
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroup>

              {sections.map((section) => {
                const hasActiveChild = section.items.some((item) =>
                  isPlatformPathActive(pathname, item.to),
                )

                return (
                  <SidebarGroup key={section.id} className="py-0">
                    <Collapsible defaultOpen className="group/collapsible">
                      <SidebarMenu>
                        <SidebarMenuItem className="rounded-xl border border-transparent transition-colors hover:border-sidebar-border">
                          <CollapsibleTrigger asChild>
                            <SidebarMenuButton
                              size="lg"
                              className="rounded-xl px-3 text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-foreground data-[active=true]:text-primary"
                              isActive={hasActiveChild}
                            >
                              <span>
                                {label(section.fallbackTitle, section.titleKey)}
                              </span>
                              <ChevronDown className="ms-auto text-sidebar-foreground/45 transition-transform group-data-[state=open]/collapsible:rotate-180" />
                            </SidebarMenuButton>
                          </CollapsibleTrigger>

                          <CollapsibleContent>
                            <SidebarMenuSub className="mx-3 mb-3 mt-1 border-sidebar-border px-2">
                              {section.items.map((item) => {
                                const ItemIcon = item.icon
                                const isActive = isPlatformPathActive(
                                  pathname,
                                  item.to,
                                )

                                return (
                                  <SidebarMenuSubItem key={item.id}>
                                    <SidebarMenuSubButton
                                      asChild
                                      isActive={isActive}
                                      className="rounded-lg px-2.5 text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground data-[active=true]:bg-primary/10 data-[active=true]:font-semibold data-[active=true]:text-primary"
                                    >
                                      <Link to={item.to}>
                                        <ItemIcon />
                                        <span>
                                          {label(
                                            item.fallbackTitle,
                                            item.titleKey,
                                          )}
                                        </span>
                                      </Link>
                                    </SidebarMenuSubButton>
                                  </SidebarMenuSubItem>
                                )
                              })}
                            </SidebarMenuSub>
                          </CollapsibleContent>
                        </SidebarMenuItem>
                      </SidebarMenu>
                    </Collapsible>
                  </SidebarGroup>
                )
              })}
            </div>
          </SidebarContent>

          <SidebarFooter className="gap-3 px-3 pb-3">
            <div className="rounded-xl border border-sidebar-border bg-sidebar-accent p-3 text-sidebar-foreground">
              <div className="flex items-center gap-3">
                <Avatar className="size-10 rounded-full border border-sidebar-border bg-primary/10">
                  <AvatarFallback className="rounded-full bg-transparent font-semibold text-primary">
                    {(user?.displayName ?? 'PU')
                      .split(' ')
                      .map((part) => part.charAt(0))
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">
                    {user?.displayName ?? 'Signed-out user'}
                  </p>
                  <p className="truncate text-xs text-sidebar-foreground/70">
                    {user?.email ?? 'No email'}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-sidebar-border pt-3">
                <Badge variant="secondary">
                  {platform?.roleLabel ?? 'Platform'}
                </Badge>
                {platform?.isOwner ? (
                  <Badge className="bg-primary/10 text-primary">Owner</Badge>
                ) : null}
              </div>
              {hasWorkspaces ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="mt-3 w-full justify-between text-sidebar-foreground/80 hover:bg-sidebar-accent-foreground/5 hover:text-sidebar-foreground"
                  onClick={() => void navigate({ to: '/dashboard' })}
                >
                  {t('platform.backToWorkspace', 'Back to workspace')}
                  <ArrowLeftRight className="size-4" />
                </Button>
              ) : null}
              <Button
                type="button"
                variant="ghost"
                className="mt-1 w-full justify-between text-sidebar-foreground/80 hover:bg-sidebar-accent-foreground/5 hover:text-sidebar-foreground"
                onClick={async () => {
                  await signOut()
                  void navigate({ to: '/sign-in' })
                }}
              >
                {t('actions.signOut', 'Sign out')}
                <LogOut className="size-4" />
              </Button>
            </div>
          </SidebarFooter>

          <SidebarRail />
        </div>
      </Sidebar>

      <SidebarInset className="min-h-svh bg-transparent">
        <header className="ops-topbar sticky top-0 z-20 px-4 py-3 md:px-8 md:py-4">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <SidebarTrigger className="rounded-full border border-border/70 bg-background/75 shadow-none" />
              <div className="min-w-0">
                <p className="ops-kicker">
                  {t('nav.platformAdmin', 'Platform Administration')}
                </p>
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <strong className="truncate text-sm font-semibold md:text-base">
                    {activeLabel}
                  </strong>
                  <span className="hidden rounded-full border border-border/70 bg-background/70 px-2.5 py-1 text-xs font-medium text-muted-foreground md:inline-flex">
                    {activeSectionLabel}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <LanguageSwitcher />
              <ThemeToggle />
            </div>
          </div>
        </header>

        <main className="px-4 pb-8 pt-5 md:px-8 md:pt-6">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  )
}

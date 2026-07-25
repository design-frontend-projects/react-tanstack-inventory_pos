'use client'

import * as React from 'react'
import {
  WorkspaceEmptyState,
  WorkspacePage,
  WorkspacePanel,
} from '#/components/layout/workspace-page'
import { Button } from '#/components/ui/button'
import { Switch } from '#/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '#/components/ui/tabs'
import { fieldInputClassName } from '#/components/forms/drawer-form'
import {
  getErrorMessage,
  notifyError,
  notifySuccess,
} from '#/lib/toast/toast-store'
import { usePlatformAccess } from '#/features/platform/use-platform-access'
import {
  usePlatSettingMutations,
  usePlatSettings,
} from '#/features/platform/use-plat-settings'
import type { PlatSettingsGroups } from '#/features/platform/use-plat-settings'

type SettingItem = PlatSettingsGroups[number]['settings'][number]

// Reusable editor for one platform setting. Renders by value type: boolean →
// switch, number → number input, secret → write-only password input, string →
// text input. Saves on blur / explicit save to avoid chatty writes.
function SettingField({
  setting,
  canManage,
  isPending,
  onSave,
}: {
  setting: SettingItem
  canManage: boolean
  isPending: boolean
  onSave: (value: string | number | boolean | null) => void
}) {
  const [draft, setDraft] = React.useState<string>(() =>
    setting.isSecret
      ? ''
      : setting.value === null || setting.value === undefined
        ? ''
        : String(setting.value),
  )
  const [dirty, setDirty] = React.useState(false)

  React.useEffect(() => {
    if (!dirty) {
      setDraft(
        setting.isSecret
          ? ''
          : setting.value === null || setting.value === undefined
            ? ''
            : String(setting.value),
      )
    }
  }, [setting.value, setting.isSecret, dirty])

  const label = setting.key.replaceAll('_', ' ')

  if (setting.valueType === 'boolean') {
    return (
      <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
        <div className="min-w-0">
          <p className="text-sm font-medium capitalize">{label}</p>
          <p className="text-xs text-muted-foreground">{setting.description}</p>
        </div>
        <Switch
          checked={setting.value === true}
          disabled={!canManage || isPending}
          onCheckedChange={(checked) => onSave(checked)}
          aria-label={label}
        />
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium capitalize">
          {label}
          {setting.isSecret && setting.hasValue ? (
            <span className="ms-2 text-xs font-normal text-emerald-600">
              set
            </span>
          ) : null}
        </p>
        <p className="text-xs text-muted-foreground">{setting.description}</p>
      </div>
      <div className="flex items-center gap-2">
        <input
          type={
            setting.isSecret
              ? 'password'
              : setting.valueType === 'number'
                ? 'number'
                : 'text'
          }
          value={draft}
          disabled={!canManage}
          placeholder={
            setting.isSecret
              ? setting.hasValue
                ? '••••••••'
                : 'Not set'
              : '—'
          }
          onChange={(event) => {
            setDraft(event.target.value)
            setDirty(true)
          }}
          className={`${fieldInputClassName} w-56`}
          aria-label={label}
        />
        {canManage && dirty ? (
          <Button
            size="sm"
            variant="outline"
            disabled={isPending}
            onClick={() => {
              const value =
                draft.trim() === ''
                  ? null
                  : setting.valueType === 'number'
                    ? Number(draft)
                    : draft
              onSave(value)
              setDirty(false)
            }}
          >
            Save
          </Button>
        ) : null}
      </div>
    </div>
  )
}

export function PlatformSettingsWorkspace() {
  const { canPlatform } = usePlatformAccess()
  const settingsQuery = usePlatSettings()
  const { updateSetting } = usePlatSettingMutations()

  if (!canPlatform('platform.settings_view')) {
    return (
      <WorkspaceEmptyState
        title="Permission required"
        description="You do not have permission to view global settings."
      />
    )
  }

  const canManage = canPlatform('platform.settings_manage')
  const groups = settingsQuery.data ?? []

  return (
    <WorkspacePage
      eyebrow="Administration"
      title="Global Settings"
      description="Platform-wide configuration: identity, providers, security policies, and operational switches."
      metrics={[
        {
          label: 'Groups',
          value: String(groups.length),
          hint: 'Setting categories',
          tone: 'red',
        },
        {
          label: 'Settings',
          value: String(
            groups.reduce((total, group) => total + group.settings.length, 0),
          ),
          hint: 'Configurable values',
          tone: 'neutral',
        },
        {
          label: 'Access',
          value: canManage ? 'Manage' : 'Read only',
          hint: 'Your permission level',
          tone: 'accent',
        },
      ]}
    >
      {settingsQuery.isPending ? (
        <WorkspaceEmptyState
          title="Loading settings…"
          description="Fetching the platform configuration."
        />
      ) : groups.length === 0 ? (
        <WorkspaceEmptyState
          title="No settings"
          description="Run pnpm db:seed to provision the settings catalog."
        />
      ) : (
        <WorkspacePanel
          eyebrow="Configuration"
          title="Settings"
          description="Secret values are write-only: they can be replaced but never read back."
        >
          <Tabs defaultValue={groups[0]?.key}>
            <TabsList className="h-auto flex-wrap">
              {groups.map((group) => (
                <TabsTrigger key={group.key} value={group.key}>
                  {group.name}
                </TabsTrigger>
              ))}
            </TabsList>
            {groups.map((group) => (
              <TabsContent
                key={group.key}
                value={group.key}
                className="mt-4 flex flex-col gap-2"
              >
                <p className="text-sm text-muted-foreground">
                  {group.description}
                </p>
                {group.settings.map((setting) => (
                  <SettingField
                    key={setting.id}
                    setting={setting}
                    canManage={canManage}
                    isPending={updateSetting.isPending}
                    onSave={(value) =>
                      updateSetting.mutate(
                        {
                          groupKey: setting.groupKey,
                          key: setting.key,
                          value,
                        },
                        {
                          onSuccess: () => notifySuccess('Setting saved.'),
                          onError: (error) =>
                            notifyError(getErrorMessage(error)),
                        },
                      )
                    }
                  />
                ))}
              </TabsContent>
            ))}
          </Tabs>
        </WorkspacePanel>
      )}
    </WorkspacePage>
  )
}

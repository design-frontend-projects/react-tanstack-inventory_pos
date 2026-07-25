'use client'

import * as React from 'react'
import { History, Plus, Trash2 } from 'lucide-react'
import { StatusChip } from '#/components/board/status-chip'
import {
  WorkspaceEmptyState,
  WorkspacePage,
  WorkspaceTimelineItem,
} from '#/components/layout/workspace-page'
import { Button } from '#/components/ui/button'
import { Switch } from '#/components/ui/switch'
import { ConfirmDialog } from '#/components/feedback/confirm-dialog'
import {
  DrawerForm,
  Field,
  fieldInputClassName,
} from '#/components/forms/drawer-form'
import {
  getErrorMessage,
  notifyError,
  notifySuccess,
} from '#/lib/toast/toast-store'
import { usePlatformAccess } from '#/features/platform/use-platform-access'
import {
  usePlatFlagHistory,
  usePlatFlagMutations,
  usePlatFlags,
} from '#/features/platform/use-plat-flags'
import type { PlatFlagRow } from '#/features/platform/use-plat-flags'

type EditorState = {
  flagId: string | null
  key: string
  name: string
  description: string
  isEnabled: boolean
  rolloutPercentage: string
  environment: 'all' | 'production' | 'staging' | 'development'
  minVersion: string
  scheduledEnableAt: string
  scheduledDisableAt: string
  assignments: Array<{
    scopeType: 'tenant' | 'plan' | 'country'
    scopeValue: string
    isEnabled: boolean
  }>
}

const emptyEditor: EditorState = {
  flagId: null,
  key: '',
  name: '',
  description: '',
  isEnabled: false,
  rolloutPercentage: '100',
  environment: 'all',
  minVersion: '',
  scheduledEnableAt: '',
  scheduledDisableAt: '',
  assignments: [],
}

function toLocalInput(value: string | null): string {
  if (!value) {
    return ''
  }
  const date = new Date(value)
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function editorFromFlag(flag: PlatFlagRow): EditorState {
  return {
    flagId: flag.id,
    key: flag.key,
    name: flag.name,
    description: flag.description ?? '',
    isEnabled: flag.isEnabled,
    rolloutPercentage: String(flag.rolloutPercentage),
    environment: flag.environment,
    minVersion: flag.minVersion ?? '',
    scheduledEnableAt: toLocalInput(flag.scheduledEnableAt),
    scheduledDisableAt: toLocalInput(flag.scheduledDisableAt),
    assignments: flag.assignments.map((assignment) => ({
      scopeType: assignment.scopeType,
      scopeValue: assignment.scopeValue,
      isEnabled: assignment.isEnabled,
    })),
  }
}

export function PlatformFeatureFlagsWorkspace() {
  const { canPlatform } = usePlatformAccess()
  const flagsQuery = usePlatFlags()
  const mutations = usePlatFlagMutations()
  const [editor, setEditor] = React.useState<EditorState | null>(null)
  const [historyFor, setHistoryFor] = React.useState<PlatFlagRow | null>(null)
  const [deleteTarget, setDeleteTarget] = React.useState<PlatFlagRow | null>(
    null,
  )
  const historyQuery = usePlatFlagHistory(historyFor?.id ?? null)

  if (!canPlatform('platform.flag_view')) {
    return (
      <WorkspaceEmptyState
        title="Permission required"
        description="You do not have permission to view feature flags."
      />
    )
  }

  const canManage = canPlatform('platform.flag_manage')
  const flags = flagsQuery.data ?? []

  const saveEditor = () => {
    if (!editor) {
      return
    }

    mutations.upsertFlag.mutate(
      {
        flagId: editor.flagId,
        key: editor.key.trim(),
        name: editor.name.trim(),
        description: editor.description.trim() || null,
        isEnabled: editor.isEnabled,
        rolloutPercentage: Number(editor.rolloutPercentage) || 0,
        environment: editor.environment,
        minVersion: editor.minVersion.trim() || null,
        scheduledEnableAt: editor.scheduledEnableAt
          ? new Date(editor.scheduledEnableAt)
          : null,
        scheduledDisableAt: editor.scheduledDisableAt
          ? new Date(editor.scheduledDisableAt)
          : null,
      },
      {
        onSuccess: (flag) => {
          mutations.setAssignments.mutate(
            {
              flagId: flag.id,
              assignments: editor.assignments.filter(
                (assignment) => assignment.scopeValue.trim().length > 0,
              ),
            },
            {
              onSuccess: () => {
                notifySuccess(`Flag "${flag.key}" saved.`)
                setEditor(null)
              },
              onError: (error) => notifyError(getErrorMessage(error)),
            },
          )
        },
        onError: (error) => notifyError(getErrorMessage(error)),
      },
    )
  }

  return (
    <WorkspacePage
      eyebrow="Administration"
      title="Feature Flags"
      description="Roll platform capabilities out safely: switches, percentage rollouts, tenant/plan/country scoping, and schedules."
      metrics={[
        {
          label: 'Flags',
          value: String(flags.length),
          hint: `${flags.filter((flag) => flag.isEnabled).length} enabled`,
          tone: 'red',
        },
        {
          label: 'Partial rollouts',
          value: String(
            flags.filter(
              (flag) => flag.isEnabled && flag.rolloutPercentage < 100,
            ).length,
          ),
          hint: 'Percentage-gated',
          tone: 'accent',
        },
        {
          label: 'Scoped',
          value: String(
            flags.filter((flag) => flag.assignments.length > 0).length,
          ),
          hint: 'With assignments',
          tone: 'neutral',
        },
      ]}
      actions={
        canManage ? (
          <Button onClick={() => setEditor({ ...emptyEditor })}>
            <Plus className="size-4" /> New flag
          </Button>
        ) : undefined
      }
    >
      {flagsQuery.isPending ? (
        <WorkspaceEmptyState
          title="Loading flags…"
          description="Fetching the feature flag registry."
        />
      ) : flags.length === 0 ? (
        <WorkspaceEmptyState
          title="No feature flags"
          description="Create your first flag to manage rollouts across tenants."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {flags.map((flag) => (
            <article
              key={flag.id}
              className="ops-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 md:p-5"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="rounded bg-muted px-1.5 py-0.5 text-sm font-semibold">
                    {flag.key}
                  </code>
                  <StatusChip tone={flag.isEnabled ? 'success' : 'neutral'} dot>
                    {flag.isEnabled ? 'enabled' : 'disabled'}
                  </StatusChip>
                  {flag.rolloutPercentage < 100 ? (
                    <StatusChip tone="info">
                      {flag.rolloutPercentage}% rollout
                    </StatusChip>
                  ) : null}
                  {flag.environment !== 'all' ? (
                    <StatusChip tone="warning">{flag.environment}</StatusChip>
                  ) : null}
                  {flag.scheduledEnableAt || flag.scheduledDisableAt ? (
                    <StatusChip tone="info">scheduled</StatusChip>
                  ) : null}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {flag.name}
                  {flag.description ? ` — ${flag.description}` : ''}
                </p>
                {flag.assignments.length > 0 ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {flag.assignments.length} assignment
                    {flag.assignments.length === 1 ? '' : 's'}:{' '}
                    {flag.assignments
                      .slice(0, 4)
                      .map(
                        (assignment) =>
                          `${assignment.scopeType}:${assignment.scopeValue} ${assignment.isEnabled ? '✓' : '✗'}`,
                      )
                      .join(', ')}
                    {flag.assignments.length > 4 ? '…' : ''}
                  </p>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  checked={flag.isEnabled}
                  disabled={!canManage || mutations.upsertFlag.isPending}
                  aria-label={`Toggle ${flag.key}`}
                  onCheckedChange={(checked) =>
                    mutations.upsertFlag.mutate(
                      {
                        flagId: flag.id,
                        key: flag.key,
                        name: flag.name,
                        description: flag.description,
                        isEnabled: checked,
                        rolloutPercentage: flag.rolloutPercentage,
                        environment: flag.environment,
                        minVersion: flag.minVersion,
                        scheduledEnableAt: flag.scheduledEnableAt
                          ? new Date(flag.scheduledEnableAt)
                          : null,
                        scheduledDisableAt: flag.scheduledDisableAt
                          ? new Date(flag.scheduledDisableAt)
                          : null,
                      },
                      {
                        onSuccess: () =>
                          notifySuccess(
                            `${flag.key} ${checked ? 'enabled' : 'disabled'}.`,
                          ),
                        onError: (error) =>
                          notifyError(getErrorMessage(error)),
                      },
                    )
                  }
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setHistoryFor(flag)}
                >
                  <History className="size-3.5" /> History
                </Button>
                {canManage ? (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setEditor(editorFromFlag(flag))}
                    >
                      Edit
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="text-destructive"
                      aria-label={`Delete ${flag.key}`}
                      onClick={() => setDeleteTarget(flag)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      )}

      <DrawerForm
        open={editor !== null}
        onOpenChange={(open) => {
          if (!open) {
            setEditor(null)
          }
        }}
        title={editor?.flagId ? 'Edit flag' : 'New flag'}
        description="Switch, rollout percentage, environment/version targeting, schedules, and scoped assignments."
        submitLabel="Save flag"
        isPending={
          mutations.upsertFlag.isPending || mutations.setAssignments.isPending
        }
        onSubmit={saveEditor}
        className="sm:max-w-xl"
      >
        {editor ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Key" required hint="e.g. billing.new-invoices">
                <input
                  required
                  value={editor.key}
                  onChange={(event) =>
                    setEditor({ ...editor, key: event.target.value })
                  }
                  className={fieldInputClassName}
                />
              </Field>
              <Field label="Name" required>
                <input
                  required
                  value={editor.name}
                  onChange={(event) =>
                    setEditor({ ...editor, name: event.target.value })
                  }
                  className={fieldInputClassName}
                />
              </Field>
            </div>
            <Field label="Description">
              <input
                value={editor.description}
                onChange={(event) =>
                  setEditor({ ...editor, description: event.target.value })
                }
                className={fieldInputClassName}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              <label className="flex items-center gap-2 pt-6 text-sm">
                <Switch
                  checked={editor.isEnabled}
                  onCheckedChange={(checked) =>
                    setEditor({ ...editor, isEnabled: checked })
                  }
                />
                Enabled
              </label>
              <Field label="Rollout %">
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={editor.rolloutPercentage}
                  onChange={(event) =>
                    setEditor({
                      ...editor,
                      rolloutPercentage: event.target.value,
                    })
                  }
                  className={fieldInputClassName}
                />
              </Field>
              <Field label="Environment">
                <select
                  value={editor.environment}
                  onChange={(event) =>
                    setEditor({
                      ...editor,
                      environment: event.target
                        .value as EditorState['environment'],
                    })
                  }
                  className={fieldInputClassName}
                >
                  <option value="all">All</option>
                  <option value="production">Production</option>
                  <option value="staging">Staging</option>
                  <option value="development">Development</option>
                </select>
              </Field>
              <Field label="Min version">
                <input
                  value={editor.minVersion}
                  onChange={(event) =>
                    setEditor({ ...editor, minVersion: event.target.value })
                  }
                  className={fieldInputClassName}
                  placeholder="1.4.0"
                />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Schedule enable">
                <input
                  type="datetime-local"
                  value={editor.scheduledEnableAt}
                  onChange={(event) =>
                    setEditor({
                      ...editor,
                      scheduledEnableAt: event.target.value,
                    })
                  }
                  className={fieldInputClassName}
                />
              </Field>
              <Field label="Schedule disable">
                <input
                  type="datetime-local"
                  value={editor.scheduledDisableAt}
                  onChange={(event) =>
                    setEditor({
                      ...editor,
                      scheduledDisableAt: event.target.value,
                    })
                  }
                  className={fieldInputClassName}
                />
              </Field>
            </div>

            <Field
              label="Assignments"
              hint="Explicit scopes win over the rollout percentage"
            >
              <div className="flex flex-col gap-2">
                {editor.assignments.map((assignment, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <select
                      aria-label="Scope type"
                      value={assignment.scopeType}
                      onChange={(event) =>
                        setEditor({
                          ...editor,
                          assignments: editor.assignments.map(
                            (entry, entryIndex) =>
                              entryIndex === index
                                ? {
                                    ...entry,
                                    scopeType: event.target.value as
                                      | 'tenant'
                                      | 'plan'
                                      | 'country',
                                  }
                                : entry,
                          ),
                        })
                      }
                      className={`${fieldInputClassName} w-28`}
                    >
                      <option value="tenant">Tenant ID</option>
                      <option value="plan">Plan code</option>
                      <option value="country">Country</option>
                    </select>
                    <input
                      aria-label="Scope value"
                      value={assignment.scopeValue}
                      onChange={(event) =>
                        setEditor({
                          ...editor,
                          assignments: editor.assignments.map(
                            (entry, entryIndex) =>
                              entryIndex === index
                                ? { ...entry, scopeValue: event.target.value }
                                : entry,
                          ),
                        })
                      }
                      className={`${fieldInputClassName} flex-1`}
                      placeholder="value"
                    />
                    <select
                      aria-label="Assignment effect"
                      value={assignment.isEnabled ? 'on' : 'off'}
                      onChange={(event) =>
                        setEditor({
                          ...editor,
                          assignments: editor.assignments.map(
                            (entry, entryIndex) =>
                              entryIndex === index
                                ? {
                                    ...entry,
                                    isEnabled: event.target.value === 'on',
                                  }
                                : entry,
                          ),
                        })
                      }
                      className={`${fieldInputClassName} w-20`}
                    >
                      <option value="on">On</option>
                      <option value="off">Off</option>
                    </select>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="Remove assignment"
                      onClick={() =>
                        setEditor({
                          ...editor,
                          assignments: editor.assignments.filter(
                            (_entry, entryIndex) => entryIndex !== index,
                          ),
                        })
                      }
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                ))}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setEditor({
                      ...editor,
                      assignments: [
                        ...editor.assignments,
                        { scopeType: 'tenant', scopeValue: '', isEnabled: true },
                      ],
                    })
                  }
                >
                  Add assignment
                </Button>
              </div>
            </Field>
          </>
        ) : null}
      </DrawerForm>

      <DrawerForm
        open={historyFor !== null}
        onOpenChange={(open) => {
          if (!open) {
            setHistoryFor(null)
          }
        }}
        title={`History: ${historyFor?.key ?? ''}`}
        description="Audited changes to this flag, most recent first."
        submitLabel="Close"
        onSubmit={() => setHistoryFor(null)}
      >
        {historyQuery.isPending ? (
          <p className="text-sm text-muted-foreground">Loading history…</p>
        ) : (historyQuery.data ?? []).length === 0 ? (
          <WorkspaceEmptyState
            title="No history"
            description="Changes to this flag will appear here."
          />
        ) : (
          <div className="flex flex-col gap-2">
            {(historyQuery.data ?? []).map((entry) => (
              <WorkspaceTimelineItem
                key={entry.id}
                leading={new Date(entry.createdAt).toLocaleDateString()}
                title={entry.actionKey.replace('platform.', '').replaceAll('_', ' ')}
                description={entry.actorEmail}
              />
            ))}
          </div>
        )}
      </DrawerForm>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null)
          }
        }}
        title="Delete feature flag"
        description={
          deleteTarget
            ? `Delete "${deleteTarget.key}"? Evaluation falls back to the default (off) everywhere.`
            : undefined
        }
        tone="destructive"
        isPending={mutations.deleteFlag.isPending}
        onConfirm={() => {
          if (!deleteTarget) {
            return
          }
          mutations.deleteFlag.mutate(
            { flagId: deleteTarget.id },
            {
              onSuccess: () => {
                notifySuccess('Flag deleted.')
                setDeleteTarget(null)
              },
              onError: (error) => notifyError(getErrorMessage(error)),
            },
          )
        }}
      />
    </WorkspacePage>
  )
}

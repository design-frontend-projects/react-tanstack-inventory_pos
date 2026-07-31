'use client'

import * as React from 'react'
import { getAccessToken } from '#/features/auth/browser-auth'
import { usePermissions } from '#/features/auth/use-permissions'
import { recordPosCashMovementServerFn } from '#/features/pos/config-server-functions'
import {
  buildPosXReportServerFn,
  closePosShiftServerFn,
  getPosSessionDetailServerFn,
  listPosSessionsServerFn,
  reconcilePosSessionServerFn,
  submitPosDrawerCountServerFn,
  getPosDrawerDenominationsServerFn,
} from '#/features/pos/shift-server-functions'
import { listPosSyncLogServerFn } from '#/features/pos/offline-server-functions'
import {
  POS_KEYS,
  usePosQuery,
  usePosTenantId,
} from '#/features/pos/shared/use-pos-query'
import { usePosRealtime } from '#/features/pos/shared/use-pos-realtime'
import {
  errorMessage,
  formatMoney,
  formatVariance,
  varianceTone,
} from '#/features/pos/shared/format'
import {
  WorkspaceEmptyState,
  WorkspacePage,
  WorkspacePanel,
} from '#/components/layout/workspace-page'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Label } from '#/features/pos/shared/field-label'
import { useQueryClient } from '@tanstack/react-query'

// Cash management for the back office: who has a drawer open, what is in it,
// and what happened when it was counted.
//
// The close-out sequence is deliberately strict — count, then Z, then reconcile —
// because that is the only order in which the numbers mean anything. A variance
// is recorded rather than blocked: refusing to close a short drawer just teaches
// cashiers to fudge the count.

type SessionStatus = 'OPEN' | 'CLOSED' | 'RECONCILED'

export function PosSessionsWorkspace() {
  const tenantId = usePosTenantId()
  const { can } = usePermissions()
  const queryClient = useQueryClient()
  usePosRealtime(['sessions', 'cash'])

  const [status, setStatus] = React.useState<SessionStatus | 'ALL'>('OPEN')
  const [selectedId, setSelectedId] = React.useState<string | null>(null)
  const [banner, setBanner] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)

  const sessions = usePosQuery(
    [POS_KEYS.sessions, status],
    listPosSessionsServerFn,
    { filters: status === 'ALL' ? {} : { status } },
    { staleTimeMs: 15_000 },
  )

  const detail = usePosQuery(
    [POS_KEYS.sessions, 'detail', selectedId],
    getPosSessionDetailServerFn,
    { posSessionId: selectedId as string },
    { enabled: Boolean(selectedId) },
  )

  const denominations = usePosQuery(
    [POS_KEYS.settings, 'denominations'],
    getPosDrawerDenominationsServerFn,
    { posRegisterId: null },
    { staleTimeMs: 5 * 60 * 1000 },
  )

  const rows = sessions.data ?? []
  const selected = detail.data
  const currency = 'EGP'

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['pos', POS_KEYS.sessions] })
  }

  async function withToken<T>(
    run: (token: string) => Promise<T>,
  ): Promise<T | null> {
    const accessToken = await getAccessToken()
    if (!accessToken || !tenantId) {
      setBanner('Your session has expired. Sign in again.')
      return null
    }
    setBusy(true)
    setBanner(null)
    try {
      return await run(accessToken)
    } catch (cause) {
      setBanner(errorMessage(cause))
      return null
    } finally {
      setBusy(false)
    }
  }

  const metrics = React.useMemo(() => {
    const open = rows.filter((row) => row.status === 'OPEN')
    const shortDrawers = rows.filter(
      (row) => row.variance !== null && Number(row.variance) < 0,
    )
    return [
      {
        label: 'Open drawers',
        value: String(open.length),
        hint: 'Currently accountable for cash',
        tone: 'red' as const,
      },
      {
        label: 'Shifts listed',
        value: String(rows.length),
        hint: status === 'ALL' ? 'All statuses' : `Status: ${status}`,
      },
      {
        label: 'Short drawers',
        value: String(shortDrawers.length),
        hint: 'Counted below expected',
        tone: shortDrawers.length > 0 ? ('accent' as const) : undefined,
      },
    ]
  }, [rows, status])

  return (
    <WorkspacePage
      eyebrow="Point of sale"
      title="Shifts and cash"
      description="Open drawers, cash movements, drawer counts and X/Z reports."
      metrics={metrics}
      actions={
        <div className="flex flex-wrap gap-2">
          {(['OPEN', 'CLOSED', 'RECONCILED', 'ALL'] as const).map((option) => (
            <Button
              key={option}
              size="sm"
              variant={status === option ? 'default' : 'outline'}
              onClick={() => setStatus(option)}
            >
              {option === 'ALL' ? 'All' : option.toLowerCase()}
            </Button>
          ))}
        </div>
      }
    >
      {banner && (
        <div className="ops-panel rounded-xl px-4 py-3 text-sm">{banner}</div>
      )}

      <WorkspacePanel
        eyebrow="Drawers"
        title="Shifts"
        description="Select a shift to see its cash position."
      >
        {sessions.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : rows.length === 0 ? (
          <WorkspaceEmptyState
            title="No shifts here"
            description="Cashiers open a shift from the till before selling."
          />
        ) : (
          <ul className="space-y-2">
            {rows.map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(row.id)}
                  className={`w-full rounded-lg border px-4 py-3 text-start ${
                    selectedId === row.id
                      ? 'border-primary bg-primary/[0.05]'
                      : 'border-border'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium">{row.registerName}</p>
                      <p className="text-xs text-muted-foreground">
                        {row.status} · float{' '}
                        {formatMoney(row.openingFloat, currency)}
                      </p>
                    </div>
                    {row.variance !== null && row.variance !== undefined && (
                      <span
                        className={`text-sm font-semibold ${
                          varianceTone(row.variance) === 'short'
                            ? 'text-destructive'
                            : varianceTone(row.variance) === 'over'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-muted-foreground'
                        }`}
                      >
                        {formatVariance(row.variance)}
                      </span>
                    )}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </WorkspacePanel>

      {selected && (
        <>
          <WorkspacePanel
            eyebrow="Position"
            title="Cash in this drawer"
            description="Expected figure the count is measured against."
          >
            <dl className="space-y-2 text-sm">
              <Row
                label="Opening float"
                value={formatMoney(selected.cash.openingFloat, currency)}
              />
              <Row
                label="Cash sales (net of change)"
                value={formatMoney(selected.cash.netCashSales, currency)}
              />
              <Row
                label="Cash movements"
                value={formatMoney(selected.cash.movementsTotal, currency)}
              />
              <div className="ops-rule my-2" />
              <Row
                label="Expected in drawer"
                value={formatMoney(selected.cash.expectedCash, currency)}
                emphasis
              />
              <div className="ops-rule my-2" />
              <Row
                label="Gross sales"
                value={formatMoney(selected.sales.grossSales, currency)}
              />
              <Row
                label="Refunds"
                value={formatMoney(selected.refundTotal, currency)}
              />
              <Row
                label="Transactions"
                value={String(selected.sales.txnCount)}
              />
            </dl>

            <div className="mt-4 flex flex-wrap gap-2">
              {can(['pos.shift_reports_view']) &&
                selected.session.status === 'OPEN' && (
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void withToken(async (token) => {
                        await buildPosXReportServerFn({
                          data: {
                            accessToken: token,
                            tenantId: tenantId as string,
                            posSessionId: selected.session.id,
                          },
                        })
                        setBanner('X report generated.')
                        refresh()
                      })
                    }
                  >
                    X report
                  </Button>
                )}

              {can(['pos.session_manage']) &&
                selected.session.status === 'OPEN' && (
                  <Button
                    disabled={busy}
                    onClick={() =>
                      void withToken(async (token) => {
                        await closePosShiftServerFn({
                          data: {
                            accessToken: token,
                            tenantId: tenantId as string,
                            input: { posSessionId: selected.session.id },
                          },
                        })
                        setBanner('Shift closed and Z report issued.')
                        refresh()
                      })
                    }
                  >
                    Close shift (Z)
                  </Button>
                )}

              {can(['pos.approve_override']) &&
                selected.session.status === 'CLOSED' && (
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void withToken(async (token) => {
                        await reconcilePosSessionServerFn({
                          data: {
                            accessToken: token,
                            tenantId: tenantId as string,
                            input: { posSessionId: selected.session.id },
                          },
                        })
                        setBanner('Variance signed off.')
                        refresh()
                      })
                    }
                  >
                    Reconcile variance
                  </Button>
                )}
            </div>
          </WorkspacePanel>

          {can(['pos.drawer_count']) && selected.session.status === 'OPEN' && (
            <DrawerCountPanel
              denominations={denominations.data ?? []}
              busy={busy}
              onSubmit={(lines, isBlind) =>
                withToken(async (token) => {
                  await submitPosDrawerCountServerFn({
                    data: {
                      accessToken: token,
                      tenantId: tenantId as string,
                      input: {
                        posSessionId: selected.session.id,
                        countType: 'CLOSING',
                        isBlind,
                        lines,
                      },
                    },
                  })
                  setBanner('Drawer counted.')
                  refresh()
                })
              }
            />
          )}

          {can(['pos.cash_in_out']) && selected.session.status === 'OPEN' && (
            <CashMovementPanel
              busy={busy}
              onSubmit={(kind, amount, notes) =>
                withToken(async (token) => {
                  await recordPosCashMovementServerFn({
                    data: {
                      accessToken: token,
                      tenantId: tenantId as string,
                      input: {
                        posSessionId: selected.session.id,
                        kind,
                        amount,
                        notes: notes || null,
                      },
                    },
                  })
                  setBanner('Cash movement recorded.')
                  refresh()
                })
              }
            />
          )}

          <WorkspacePanel
            eyebrow="Audit"
            title="Cash movements"
            description="Every non-sale movement of cash in this shift."
          >
            {selected.cashMovements.length === 0 ? (
              <WorkspaceEmptyState
                title="No movements"
                description="Nothing beyond sales has touched this drawer."
              />
            ) : (
              <ul className="space-y-2 text-sm">
                {selected.cashMovements.map((movement) => (
                  <li
                    key={movement.id}
                    className="flex items-center justify-between rounded-lg border border-border px-4 py-2"
                  >
                    <div>
                      <p className="font-medium">{movement.kind}</p>
                      {movement.notes && (
                        <p className="text-xs text-muted-foreground">
                          {movement.notes}
                        </p>
                      )}
                    </div>
                    <span className="font-semibold">
                      {formatVariance(movement.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </WorkspacePanel>

          {can(['pos.offline_sync_manage']) && <OfflineSyncPanel />}

          <WorkspacePanel
            eyebrow="Reports"
            title="X and Z reports"
            description="Filed snapshots. A Z report is never rewritten."
          >
            {selected.shiftReports.length === 0 ? (
              <WorkspaceEmptyState
                title="No reports yet"
                description="An X report can be pulled at any time; the Z is issued at close."
              />
            ) : (
              <ul className="space-y-2 text-sm">
                {selected.shiftReports.map((report) => (
                  <li
                    key={report.id}
                    className="flex items-center justify-between rounded-lg border border-border px-4 py-2"
                  >
                    <div>
                      <p className="font-medium">
                        {report.reportNumber} · {report.kind}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Net {formatMoney(report.netSales, currency)} ·{' '}
                        {report.txnCount} txns
                      </p>
                    </div>
                    <span className="text-sm font-semibold">
                      {formatVariance(report.variance)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </WorkspacePanel>
        </>
      )}
    </WorkspacePage>
  )
}

// Offline sales that could not be settled automatically.
//
// A replay whose total drifted beyond the tenant's tolerance still posts — the
// goods left the shelf either way — but it lands here for a human to look at
// rather than being written off silently.
function OfflineSyncPanel() {
  const log = usePosQuery(
    [POS_KEYS.syncLog],
    listPosSyncLogServerFn,
    undefined,
    {
      staleTimeMs: 30_000,
    },
  )

  const rows = (log.data ?? []) as Array<{
    id: string
    idempotencyKey: string
    kind: string
    status: string
    deviceId: string | null
    attemptCount: number
    errorCode: string | null
  }>

  const unsettled = rows.filter(
    (row) => row.status === 'VARIANCE' || row.status === 'FAILED',
  )

  return (
    <WorkspacePanel
      eyebrow="Offline"
      title="Sync log"
      description="Sales captured while the till was offline."
    >
      {rows.length === 0 ? (
        <WorkspaceEmptyState
          title="Nothing queued"
          description="No offline sales have been submitted from this tenant."
        />
      ) : (
        <>
          {unsettled.length > 0 && (
            <p className="mb-3 text-sm text-amber-600 dark:text-amber-400">
              {unsettled.length} submission
              {unsettled.length === 1 ? '' : 's'} need review.
            </p>
          )}
          <ul className="space-y-2 text-sm">
            {rows.slice(0, 25).map((row) => (
              <li
                key={row.id}
                className="flex items-center justify-between rounded-lg border border-border px-4 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">
                    {row.kind} · {row.status}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {row.deviceId ?? 'unknown device'}
                    {row.attemptCount > 1
                      ? ` · ${row.attemptCount} attempts`
                      : ''}
                    {row.errorCode ? ` — ${row.errorCode}` : ''}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </WorkspacePanel>
  )
}

function Row({
  label,
  value,
  emphasis,
}: {
  label: string
  value: string
  emphasis?: boolean
}) {
  return (
    <div className="flex justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={emphasis ? 'text-base font-semibold' : ''}>{value}</dd>
    </div>
  )
}

function DrawerCountPanel({
  denominations,
  busy,
  onSubmit,
}: {
  denominations: Array<string>
  busy: boolean
  onSubmit: (
    lines: Array<{ denomination: string; quantity: number }>,
    isBlind: boolean,
  ) => Promise<unknown>
}) {
  const [counts, setCounts] = React.useState<Record<string, string>>({})
  const [isBlind, setIsBlind] = React.useState(false)

  const total = denominations.reduce(
    (sum, denomination) =>
      sum + Number(denomination) * Number(counts[denomination] || 0),
    0,
  )

  return (
    <WorkspacePanel
      eyebrow="Reconcile"
      title="Count the drawer"
      description="Enter how many of each note and coin are physically present."
    >
      <div className="grid gap-3 sm:grid-cols-3">
        {denominations.map((denomination) => (
          <div key={denomination} className="space-y-1">
            <Label htmlFor={`d-${denomination}`}>{denomination}</Label>
            <Input
              id={`d-${denomination}`}
              inputMode="numeric"
              value={counts[denomination] ?? ''}
              placeholder="0"
              onChange={(event) =>
                setCounts((current) => ({
                  ...current,
                  [denomination]: event.target.value,
                }))
              }
            />
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={isBlind}
            onChange={(event) => setIsBlind(event.target.checked)}
          />
          {/* A blind count hides the expected figure so the count is a genuine
              measurement rather than a number typed to match. */}
          Blind count
        </label>
        <p className="text-sm">
          Counted total: <strong>{total.toFixed(2)}</strong>
        </p>
        <Button
          disabled={busy || total <= 0}
          onClick={() =>
            void onSubmit(
              denominations
                .filter((denomination) => Number(counts[denomination] || 0) > 0)
                .map((denomination) => ({
                  denomination,
                  quantity: Number(counts[denomination]),
                })),
              isBlind,
            ).then(() => setCounts({}))
          }
        >
          Submit count
        </Button>
      </div>
    </WorkspacePanel>
  )
}

function CashMovementPanel({
  busy,
  onSubmit,
}: {
  busy: boolean
  onSubmit: (
    kind: 'CASH_IN' | 'CASH_OUT' | 'SAFE_DROP' | 'PAID_OUT',
    amount: string,
    notes: string,
  ) => Promise<unknown>
}) {
  const [kind, setKind] = React.useState<
    'CASH_IN' | 'CASH_OUT' | 'SAFE_DROP' | 'PAID_OUT'
  >('SAFE_DROP')
  const [amount, setAmount] = React.useState('')
  const [notes, setNotes] = React.useState('')

  return (
    <WorkspacePanel
      eyebrow="Cash"
      title="Move cash"
      description="Safe drops, pay-outs and float top-ups. Direction comes from the type."
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="movement-kind">Type</Label>
          <select
            id="movement-kind"
            value={kind}
            onChange={(event) => setKind(event.target.value as typeof kind)}
            className="h-11 w-full rounded-lg border border-border bg-background px-2 text-sm"
          >
            <option value="SAFE_DROP">Safe drop</option>
            <option value="CASH_IN">Cash in</option>
            <option value="CASH_OUT">Cash out</option>
            <option value="PAID_OUT">Paid out</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="movement-amount">Amount</Label>
          <Input
            id="movement-amount"
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="movement-notes">Note</Label>
          <Input
            id="movement-notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </div>
      </div>

      <Button
        className="mt-4"
        disabled={busy || Number(amount) <= 0}
        onClick={() =>
          void onSubmit(kind, String(Number(amount).toFixed(2)), notes).then(
            () => {
              setAmount('')
              setNotes('')
            },
          )
        }
      >
        Record movement
      </Button>
    </WorkspacePanel>
  )
}

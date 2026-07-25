'use client'

import * as React from 'react'
import { Link } from '@tanstack/react-router'
import { StatusChip } from '#/components/board/status-chip'
import {
  DetailMetaGrid,
  DetailPage,
  DetailPageHeader,
} from '#/components/layout/detail-page'
import {
  WorkspaceEmptyState,
  WorkspacePanel,
  WorkspaceTimelineItem,
} from '#/components/layout/workspace-page'
import { Button } from '#/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '#/components/ui/tabs'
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
import { usePlatPlans } from '#/features/platform/use-plat-plans'
import {
  usePlatSubscriptionDetail,
  usePlatSubscriptionMutations,
} from '#/features/platform/use-plat-subscriptions'
import { subscriptionStatusTone } from '#/features/platform/subscriptions-workspace'

function formatDate(value: string | null | undefined) {
  return value ? new Date(value).toLocaleDateString() : '—'
}

type PendingAction = 'renew' | 'cancel' | 'pause' | 'resume' | null

export function PlatformSubscriptionDetailWorkspace({
  subscriptionId,
}: {
  subscriptionId: string
}) {
  const { canPlatform } = usePlatformAccess()
  const detailQuery = usePlatSubscriptionDetail(subscriptionId)
  const mutations = usePlatSubscriptionMutations()
  const plansQuery = usePlatPlans()
  const subscription = detailQuery.data

  const [pendingAction, setPendingAction] = React.useState<PendingAction>(null)
  const [changePlanOpen, setChangePlanOpen] = React.useState(false)
  const [selectedPlanId, setSelectedPlanId] = React.useState('')
  const [extendOpen, setExtendOpen] = React.useState(false)
  const [extendDays, setExtendDays] = React.useState('30')
  const [refundOpen, setRefundOpen] = React.useState(false)
  const [refundAmount, setRefundAmount] = React.useState('')
  const [refundReference, setRefundReference] = React.useState('')
  const [invoiceOpen, setInvoiceOpen] = React.useState(false)
  const [invoiceDescription, setInvoiceDescription] = React.useState(
    'Subscription fee',
  )
  const [invoiceAmount, setInvoiceAmount] = React.useState('')
  const [paymentFor, setPaymentFor] = React.useState<{
    invoiceId: string
    remaining: string
  } | null>(null)
  const [paymentAmount, setPaymentAmount] = React.useState('')
  const [paymentMethod, setPaymentMethod] = React.useState<
    'manual' | 'bank_transfer' | 'card' | 'cash' | 'other'
  >('bank_transfer')

  if (!canPlatform('platform.subscription_view')) {
    return (
      <WorkspaceEmptyState
        title="Permission required"
        description="You do not have permission to view subscriptions."
      />
    )
  }

  const canManage = canPlatform('platform.subscription_manage')

  return (
    <DetailPage
      isLoading={detailQuery.isPending}
      isError={detailQuery.isError && !detailQuery.isPending}
      notFound={!detailQuery.isPending && !detailQuery.isError && !subscription}
      header={
        <DetailPageHeader
          eyebrow="Subscriptions"
          title={subscription ? subscription.tenantName : 'Subscription'}
          description={
            subscription
              ? `${subscription.planName} · ${subscription.billingCycle} billing`
              : undefined
          }
          backTo="/platform/subscriptions"
          backLabel="All subscriptions"
          status={
            subscription ? (
              <span className="flex items-center gap-1">
                <StatusChip
                  tone={subscriptionStatusTone[subscription.status] ?? 'neutral'}
                  dot
                >
                  {subscription.status}
                </StatusChip>
                {subscription.isPaused ? (
                  <StatusChip tone="warning">paused</StatusChip>
                ) : null}
              </span>
            ) : null
          }
          actions={
            subscription && canManage ? (
              <>
                <Button onClick={() => setPendingAction('renew')}>Renew</Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setSelectedPlanId(subscription.planId)
                    setChangePlanOpen(true)
                  }}
                >
                  Change plan
                </Button>
                <Button variant="outline" onClick={() => setExtendOpen(true)}>
                  Extend
                </Button>
                {subscription.isPaused ? (
                  <Button
                    variant="outline"
                    onClick={() => setPendingAction('resume')}
                  >
                    Resume
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    onClick={() => setPendingAction('pause')}
                  >
                    Pause
                  </Button>
                )}
                {canPlatform('platform.subscription_refund') ? (
                  <Button variant="outline" onClick={() => setRefundOpen(true)}>
                    Refund
                  </Button>
                ) : null}
                {subscription.status !== 'canceled' ? (
                  <Button
                    variant="destructive"
                    onClick={() => setPendingAction('cancel')}
                  >
                    Cancel
                  </Button>
                ) : null}
              </>
            ) : null
          }
        />
      }
    >
      {subscription ? (
        <>
          <DetailMetaGrid
            entries={[
              {
                label: 'Tenant',
                value: (
                  <Link
                    to="/platform/tenants/$tenantId"
                    params={{ tenantId: subscription.tenantId }}
                    className="text-primary hover:underline"
                  >
                    {subscription.tenantName}
                  </Link>
                ),
              },
              { label: 'Plan', value: subscription.planName },
              {
                label: 'Price',
                value: `${subscription.priceMonthly} ${subscription.currency}/mo`,
              },
              {
                label: 'Auto-renew',
                value: subscription.autoRenew ? 'Yes' : 'No',
              },
              { label: 'Started', value: formatDate(subscription.startedAt) },
              {
                label: 'Trial ends',
                value: formatDate(subscription.trialEndsAt),
              },
              {
                label: 'Period ends',
                value: formatDate(subscription.currentPeriodEnd),
              },
              {
                label: 'Canceled',
                value: subscription.canceledAt
                  ? `${formatDate(subscription.canceledAt)} (${subscription.cancelReason ?? 'no reason'})`
                  : 'No',
              },
            ]}
          />

          <Tabs defaultValue="invoices">
            <TabsList>
              <TabsTrigger value="invoices">
                Invoices ({subscription.invoices.length})
              </TabsTrigger>
              <TabsTrigger value="timeline">
                Timeline ({subscription.events.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="invoices" className="mt-4">
              <WorkspacePanel
                eyebrow="Billing"
                title="Invoices & payments"
                description="Administrative billing records for this subscription."
              >
                {canManage ? (
                  <div className="mb-4">
                    <Button size="sm" onClick={() => setInvoiceOpen(true)}>
                      New invoice
                    </Button>
                  </div>
                ) : null}

                {subscription.invoices.length > 0 ? (
                  <div className="flex flex-col gap-3">
                    {subscription.invoices.map((invoice) => (
                      <div
                        key={invoice.id}
                        className="rounded-lg border border-border bg-card p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-medium">{invoice.number}</span>
                            <StatusChip
                              tone={
                                invoice.status === 'paid'
                                  ? 'success'
                                  : invoice.status === 'issued'
                                    ? 'info'
                                    : invoice.status === 'overdue'
                                      ? 'warning'
                                      : invoice.status === 'void' ||
                                          invoice.status === 'refunded'
                                        ? 'danger'
                                        : 'neutral'
                              }
                            >
                              {invoice.status}
                            </StatusChip>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold tabular-nums">
                              {invoice.totalAmount} {invoice.currency}
                            </span>
                            {canManage && invoice.status === 'draft' ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  mutations.invoiceAction.mutate(
                                    {
                                      invoiceId: invoice.id,
                                      action: 'issue',
                                    },
                                    {
                                      onSuccess: () =>
                                        notifySuccess('Invoice issued.'),
                                      onError: (error) =>
                                        notifyError(getErrorMessage(error)),
                                    },
                                  )
                                }
                              >
                                Issue
                              </Button>
                            ) : null}
                            {canManage &&
                            ['draft', 'issued', 'overdue'].includes(
                              invoice.status,
                            ) ? (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    const remaining = (
                                      Number(invoice.totalAmount) -
                                      Number(invoice.amountPaid)
                                    ).toFixed(2)
                                    setPaymentFor({
                                      invoiceId: invoice.id,
                                      remaining,
                                    })
                                    setPaymentAmount(remaining)
                                  }}
                                >
                                  Record payment
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="text-destructive"
                                  onClick={() =>
                                    mutations.invoiceAction.mutate(
                                      {
                                        invoiceId: invoice.id,
                                        action: 'void',
                                      },
                                      {
                                        onSuccess: () =>
                                          notifySuccess('Invoice voided.'),
                                        onError: (error) =>
                                          notifyError(getErrorMessage(error)),
                                      },
                                    )
                                  }
                                >
                                  Void
                                </Button>
                              </>
                            ) : null}
                          </div>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Issued {formatDate(invoice.issueDate)} · due{' '}
                          {formatDate(invoice.dueDate)} · paid{' '}
                          {invoice.amountPaid} / {invoice.totalAmount}
                        </p>
                        {invoice.payments.length > 0 ? (
                          <div className="mt-3 flex flex-col gap-1 border-t border-border pt-2">
                            {invoice.payments.map((payment) => (
                              <p
                                key={payment.id}
                                className="text-xs text-muted-foreground"
                              >
                                {payment.status === 'refunded' ? '↩' : '✓'}{' '}
                                {payment.amount} {payment.currency} ·{' '}
                                {payment.method} ·{' '}
                                {formatDate(payment.paidAt)}
                                {payment.reference
                                  ? ` · ${payment.reference}`
                                  : ''}
                              </p>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : (
                  <WorkspaceEmptyState
                    title="No invoices"
                    description="No invoices have been recorded for this subscription."
                  />
                )}
              </WorkspacePanel>
            </TabsContent>

            <TabsContent value="timeline" className="mt-4">
              <WorkspacePanel
                eyebrow="History"
                title="Subscription timeline"
                description="Every lifecycle event, most recent first."
              >
                {subscription.events.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    {subscription.events.map((event) => (
                      <WorkspaceTimelineItem
                        key={event.id}
                        leading={formatDate(event.effectiveAt)}
                        title={event.eventType.replaceAll('_', ' ')}
                        description={
                          [
                            event.amount
                              ? `${event.amount} ${event.currency ?? ''}`
                              : null,
                            event.notes,
                          ]
                            .filter(Boolean)
                            .join(' · ') || '—'
                        }
                      />
                    ))}
                  </div>
                ) : (
                  <WorkspaceEmptyState
                    title="No events"
                    description="Lifecycle events will appear here."
                  />
                )}
              </WorkspacePanel>
            </TabsContent>
          </Tabs>

          <ConfirmDialog
            open={pendingAction !== null}
            onOpenChange={(open) => {
              if (!open) {
                setPendingAction(null)
              }
            }}
            title={`Confirm ${pendingAction ?? ''}`}
            description={`Apply "${pendingAction ?? ''}" to the ${subscription.tenantName} subscription?`}
            tone={pendingAction === 'cancel' ? 'destructive' : 'default'}
            isPending={mutations.applyAction.isPending}
            onConfirm={() => {
              if (!pendingAction) {
                return
              }
              mutations.applyAction.mutate(
                {
                  subscriptionId,
                  action: pendingAction,
                  reason: null,
                },
                {
                  onSuccess: () => {
                    notifySuccess(`Subscription ${pendingAction} applied.`)
                    setPendingAction(null)
                  },
                  onError: (error) => notifyError(getErrorMessage(error)),
                },
              )
            }}
          />

          <DrawerForm
            open={changePlanOpen}
            onOpenChange={setChangePlanOpen}
            title="Change plan"
            description="Upgrade or downgrade this subscription. The change is recorded in the timeline."
            submitLabel="Apply plan"
            isPending={mutations.changePlan.isPending}
            submitDisabled={
              selectedPlanId.length === 0 ||
              selectedPlanId === subscription.planId
            }
            onSubmit={() =>
              mutations.changePlan.mutate(
                { subscriptionId, planId: selectedPlanId },
                {
                  onSuccess: () => {
                    notifySuccess('Plan changed.')
                    setChangePlanOpen(false)
                  },
                  onError: (error) => notifyError(getErrorMessage(error)),
                },
              )
            }
          >
            <Field label="Plan" required>
              <select
                value={selectedPlanId}
                onChange={(event) => setSelectedPlanId(event.target.value)}
                className={fieldInputClassName}
              >
                {(plansQuery.data ?? [])
                  .filter((plan) => !plan.isArchived)
                  .map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.name} — {plan.priceMonthly} {plan.currency}/mo
                    </option>
                  ))}
              </select>
            </Field>
          </DrawerForm>

          <DrawerForm
            open={extendOpen}
            onOpenChange={setExtendOpen}
            title="Extend subscription"
            description="Push the current period (or trial) end date forward."
            submitLabel="Extend"
            isPending={mutations.extend.isPending}
            onSubmit={() =>
              mutations.extend.mutate(
                { subscriptionId, days: Number(extendDays) },
                {
                  onSuccess: () => {
                    notifySuccess('Subscription extended.')
                    setExtendOpen(false)
                  },
                  onError: (error) => notifyError(getErrorMessage(error)),
                },
              )
            }
          >
            <Field label="Days" required hint="1 – 365">
              <input
                type="number"
                min={1}
                max={365}
                required
                value={extendDays}
                onChange={(event) => setExtendDays(event.target.value)}
                className={fieldInputClassName}
              />
            </Field>
          </DrawerForm>

          <DrawerForm
            open={refundOpen}
            onOpenChange={setRefundOpen}
            title="Record refund"
            description="Creates a refund payment record and a timeline event."
            submitLabel="Record refund"
            isPending={mutations.refund.isPending}
            onSubmit={() =>
              mutations.refund.mutate(
                {
                  subscriptionId,
                  amount: refundAmount,
                  reference: refundReference || null,
                },
                {
                  onSuccess: () => {
                    notifySuccess('Refund recorded.')
                    setRefundOpen(false)
                    setRefundAmount('')
                    setRefundReference('')
                  },
                  onError: (error) => notifyError(getErrorMessage(error)),
                },
              )
            }
          >
            <Field label={`Amount (${subscription.currency})`} required>
              <input
                required
                value={refundAmount}
                onChange={(event) => setRefundAmount(event.target.value)}
                className={fieldInputClassName}
                placeholder="0.00"
              />
            </Field>
            <Field label="Reference">
              <input
                value={refundReference}
                onChange={(event) => setRefundReference(event.target.value)}
                className={fieldInputClassName}
              />
            </Field>
          </DrawerForm>

          <DrawerForm
            open={invoiceOpen}
            onOpenChange={setInvoiceOpen}
            title="New invoice"
            description="A single-line administrative invoice for this subscription."
            submitLabel="Create draft"
            isPending={mutations.createInvoice.isPending}
            onSubmit={() =>
              mutations.createInvoice.mutate(
                {
                  subscriptionId,
                  dueInDays: 14,
                  taxRate: 0,
                  lines: [
                    {
                      description: invoiceDescription,
                      quantity: 1,
                      unitPrice: invoiceAmount,
                    },
                  ],
                },
                {
                  onSuccess: () => {
                    notifySuccess('Invoice created.')
                    setInvoiceOpen(false)
                    setInvoiceAmount('')
                  },
                  onError: (error) => notifyError(getErrorMessage(error)),
                },
              )
            }
          >
            <Field label="Description" required>
              <input
                required
                value={invoiceDescription}
                onChange={(event) => setInvoiceDescription(event.target.value)}
                className={fieldInputClassName}
              />
            </Field>
            <Field label={`Amount (${subscription.currency})`} required>
              <input
                required
                value={invoiceAmount}
                onChange={(event) => setInvoiceAmount(event.target.value)}
                className={fieldInputClassName}
                placeholder="0.00"
              />
            </Field>
          </DrawerForm>

          <DrawerForm
            open={paymentFor !== null}
            onOpenChange={(open) => {
              if (!open) {
                setPaymentFor(null)
              }
            }}
            title="Record payment"
            description={`Outstanding: ${paymentFor?.remaining ?? '0'} ${subscription.currency}`}
            submitLabel="Record payment"
            isPending={mutations.recordPayment.isPending}
            onSubmit={() => {
              if (!paymentFor) {
                return
              }
              mutations.recordPayment.mutate(
                {
                  invoiceId: paymentFor.invoiceId,
                  amount: paymentAmount,
                  method: paymentMethod,
                },
                {
                  onSuccess: () => {
                    notifySuccess('Payment recorded.')
                    setPaymentFor(null)
                  },
                  onError: (error) => notifyError(getErrorMessage(error)),
                },
              )
            }}
          >
            <Field label={`Amount (${subscription.currency})`} required>
              <input
                required
                value={paymentAmount}
                onChange={(event) => setPaymentAmount(event.target.value)}
                className={fieldInputClassName}
              />
            </Field>
            <Field label="Method" required>
              <select
                value={paymentMethod}
                onChange={(event) =>
                  setPaymentMethod(
                    event.target.value as typeof paymentMethod,
                  )
                }
                className={fieldInputClassName}
              >
                <option value="bank_transfer">Bank transfer</option>
                <option value="card">Card</option>
                <option value="cash">Cash</option>
                <option value="manual">Manual</option>
                <option value="other">Other</option>
              </select>
            </Field>
          </DrawerForm>
        </>
      ) : (
        <div />
      )}
    </DetailPage>
  )
}

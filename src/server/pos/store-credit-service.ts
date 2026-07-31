import { prisma } from '#/server/db/client'
import { NotFoundError, ValidationError } from '#/server/auth/errors'
import { dec, isPositive } from '#/lib/money/decimal'
import { createAuditLog } from '#/server/repos/audit-log-repo'
import * as opsRepo from '#/server/repos/pos-ops-repo'
import type { PrismaClientLike } from '#/server/db/types'
import type { CurrentUserContext } from '#/types/auth'

// Store credit (customer wallet).
//
// `crm_loyalty_accounts.wallet_balance` existed with no ledger behind it — a
// balance nobody could audit. `crm_wallet_transactions` is that missing ledger,
// and every mutation here writes one. The balance itself moves through
// `adjustWalletBalance`, a guarded conditional update that returns null rather
// than overdrawing, so two concurrent redemptions cannot both succeed.

export interface StoreCreditMovementInput {
  customerId: string
  amount: string
  sourceDocType?: string | null
  sourceDocId?: string | null
  reference?: string | null
  note?: string | null
  actorProfileId?: string | null
}

export interface StoreCreditResult {
  transactionId: string
  balanceAfter: string
}

async function ensureAccount(
  tenantId: string,
  customerId: string,
  client: PrismaClientLike,
) {
  const existing = await opsRepo.findLoyaltyAccount(
    tenantId,
    customerId,
    client,
  )
  if (existing) {
    return existing
  }
  // A customer can be issued store credit before they ever earn a loyalty point,
  // so the account is created on demand rather than assumed.
  return client.crmLoyaltyAccount.create({
    data: {
      tenantId,
      customerId,
      pointsBalance: 0,
      lifetimePoints: 0,
      walletBalance: 0,
    },
  })
}

// Add credit — a refund to store credit, a goodwill gesture, or a top-up.
export async function issueStoreCreditInTx(
  tx: PrismaClientLike,
  tenantId: string,
  input: StoreCreditMovementInput & {
    kind?: 'CREDIT' | 'REFUND' | 'ADJUSTMENT'
  },
): Promise<StoreCreditResult> {
  if (!isPositive(input.amount)) {
    throw new ValidationError('Store credit amount must be positive')
  }
  await ensureAccount(tenantId, input.customerId, tx)

  const result = await opsRepo.adjustWalletBalance(
    tenantId,
    input.customerId,
    dec(input.amount).toString(),
    tx,
  )
  if (!result) {
    throw new ValidationError('Could not credit the customer wallet')
  }

  const transaction = await opsRepo.recordWalletTransaction(
    tenantId,
    {
      customerId: input.customerId,
      kind: input.kind ?? 'CREDIT',
      amount: dec(input.amount).toString(),
      balanceAfter: result.balanceAfter,
      sourceDocType: input.sourceDocType ?? null,
      sourceDocId: input.sourceDocId ?? null,
      reference: input.reference ?? null,
      note: input.note ?? null,
      actorProfileId: input.actorProfileId ?? null,
    },
    tx,
  )

  return { transactionId: transaction.id, balanceAfter: result.balanceAfter }
}

// Spend credit. Called from inside the checkout transaction so a rolled-back
// sale restores the balance.
export async function redeemStoreCreditInTx(
  tx: PrismaClientLike,
  tenantId: string,
  input: StoreCreditMovementInput,
): Promise<StoreCreditResult> {
  if (!isPositive(input.amount)) {
    throw new ValidationError('Redemption amount must be positive')
  }

  const account = await opsRepo.findLoyaltyAccount(
    tenantId,
    input.customerId,
    tx,
  )
  if (!account) {
    throw new NotFoundError('This customer has no store credit account')
  }

  const result = await opsRepo.adjustWalletBalance(
    tenantId,
    input.customerId,
    dec(input.amount).negated().toString(),
    tx,
  )
  if (!result) {
    throw new ValidationError('Insufficient store credit')
  }

  const transaction = await opsRepo.recordWalletTransaction(
    tenantId,
    {
      customerId: input.customerId,
      kind: 'DEBIT',
      amount: dec(input.amount).negated().toString(),
      balanceAfter: result.balanceAfter,
      sourceDocType: input.sourceDocType ?? null,
      sourceDocId: input.sourceDocId ?? null,
      reference: input.reference ?? null,
      note: input.note ?? null,
      actorProfileId: input.actorProfileId ?? null,
    },
    tx,
  )

  return { transactionId: transaction.id, balanceAfter: result.balanceAfter }
}

export async function issueStoreCredit(
  context: CurrentUserContext,
  tenantId: string,
  input: StoreCreditMovementInput,
) {
  const result = await prisma.$transaction(async (tx) => {
    const issued = await issueStoreCreditInTx(tx, tenantId, {
      ...input,
      actorProfileId: context.profileId,
    })
    await createAuditLog(
      {
        tenantId,
        actorProfileId: context.profileId,
        actorEmail: context.email,
        actionKey: 'pos.store_credit_issue',
        entityType: 'crm_wallet_transaction',
        entityId: issued.transactionId,
        newValues: { customerId: input.customerId, amount: input.amount },
      },
      tx,
    )
    return issued
  })
  return result
}

export async function getStoreCreditBalance(
  _context: CurrentUserContext,
  tenantId: string,
  customerId: string,
) {
  const account = await opsRepo.findLoyaltyAccount(tenantId, customerId)
  return {
    customerId,
    walletBalance: account?.walletBalance.toString() ?? '0',
    pointsBalance: account?.pointsBalance ?? 0,
  }
}

export async function listStoreCreditHistory(
  _context: CurrentUserContext,
  tenantId: string,
  customerId: string,
) {
  const rows = await opsRepo.listWalletTransactions(tenantId, customerId)
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    amount: row.amount.toString(),
    balanceAfter: row.balanceAfter.toString(),
    sourceDocType: row.sourceDocType,
    sourceDocId: row.sourceDocId,
    reference: row.reference,
    note: row.note,
    createdAt: row.createdAt,
  }))
}

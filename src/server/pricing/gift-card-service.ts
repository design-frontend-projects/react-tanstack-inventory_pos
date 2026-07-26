import { prisma } from '#/server/db/client'
import { NotFoundError, ValidationError } from '#/server/auth/errors'
import { appendDomainEvent } from '#/server/events/event-outbox'
import { dec, isPositive } from '#/lib/money/decimal'
import * as growthRepo from '#/server/repos/res-growth-repo'
import type {
  ResGiftCard,
  ResGiftCardTransaction,
} from '#/server/db/generated/prisma/client'
import type { PrismaClientLike } from '#/server/db/types'
import type { CurrentUserContext } from '#/types/auth'

// Gift card lifecycle: issue → reload → redeem, with a full transaction ledger.
// Shared by restaurant orders and retail POS checkout. Balances never go
// negative — `growthRepo.adjustGiftCardBalance` performs a guarded update and
// returns null rather than overdrawing.
//
// Redemption comes in two flavours deliberately:
//   * `redeemGiftCardInTx` runs inside a caller-owned transaction, so POS
//     checkout settles the card in the same atomic unit as the sale. If the sale
//     rolls back, the balance is restored.
//   * `redeemGiftCard` opens its own transaction, for standalone redemption.

function serializeCard(
  row: ResGiftCard & { transactions?: Array<ResGiftCardTransaction> },
) {
  return {
    ...row,
    balance: row.balance.toString(),
    issuedAmount: row.issuedAmount.toString(),
    transactions: row.transactions?.map((txn) => ({
      id: txn.id,
      kind: txn.kind,
      amount: txn.amount.toString(),
      balanceAfter: txn.balanceAfter.toString(),
      orderId: txn.orderId,
      reference: txn.reference,
      createdAt: txn.createdAt.toISOString(),
    })),
  }
}

export async function listGiftCards(
  _context: CurrentUserContext,
  tenantId: string,
) {
  const rows = await growthRepo.listGiftCards(tenantId)
  return rows.map((row) => serializeCard(row))
}

export async function getGiftCard(
  _context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const card = await growthRepo.findGiftCardById(tenantId, id)
  if (!card) {
    throw new NotFoundError('Gift card not found')
  }
  return serializeCard(card)
}

export async function issueGiftCard(
  context: CurrentUserContext,
  tenantId: string,
  input: {
    code: string
    customerId?: string | null
    initialBalance: string
    expiresAt?: string | null
  },
) {
  if (!isPositive(input.initialBalance)) {
    throw new ValidationError('Initial balance must be positive')
  }
  const existing = await growthRepo.findGiftCardByCode(tenantId, input.code)
  if (existing) {
    throw new ValidationError('A card with this code already exists')
  }

  const card = await prisma.$transaction(async (tx) => {
    const created = await growthRepo.createGiftCard(
      tenantId,
      {
        code: input.code,
        customerId: input.customerId ?? null,
        initialBalance: input.initialBalance,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
      },
      tx,
    )
    await growthRepo.recordGiftCardTxn(
      tenantId,
      {
        giftCardId: created.id,
        kind: 'ISSUE',
        amount: input.initialBalance,
        balanceAfter: input.initialBalance,
      },
      tx,
    )
    await appendDomainEvent(tx, {
      tenantId,
      eventType: 'restaurant_gift_card.issued',
      aggregateType: 'restaurant_gift_card',
      aggregateId: created.id,
      customerId: created.customerId,
      actorProfileId: context.profileId,
      payload: {
        cardId: created.id,
        code: created.code,
        initialBalance: input.initialBalance,
        customerId: created.customerId,
      },
    })
    return created
  })

  return serializeCard(card)
}

export async function reloadGiftCard(
  context: CurrentUserContext,
  tenantId: string,
  input: { id: string; amount: string },
) {
  if (!isPositive(input.amount)) {
    throw new ValidationError('Reload amount must be positive')
  }
  const card = await growthRepo.findGiftCardById(tenantId, input.id)
  if (!card) {
    throw new NotFoundError('Gift card not found')
  }
  if (card.status === 'FROZEN' || card.status === 'EXPIRED') {
    throw new ValidationError('This card cannot be reloaded')
  }

  await prisma.$transaction(async (tx) => {
    const result = await growthRepo.adjustGiftCardBalance(
      tenantId,
      input.id,
      input.amount,
      tx,
    )
    if (!result) {
      throw new ValidationError('Reload failed')
    }
    await growthRepo.recordGiftCardTxn(
      tenantId,
      {
        giftCardId: input.id,
        kind: 'RELOAD',
        amount: input.amount,
        balanceAfter: result.balanceAfter,
      },
      tx,
    )
    await appendDomainEvent(tx, {
      tenantId,
      eventType: 'restaurant_gift_card.reloaded',
      aggregateType: 'restaurant_gift_card',
      aggregateId: input.id,
      customerId: card.customerId,
      actorProfileId: context.profileId,
      payload: {
        cardId: input.id,
        amount: input.amount,
        balanceAfter: result.balanceAfter,
        customerId: card.customerId,
      },
    })
  })

  return getGiftCard(context, tenantId, input.id)
}

export interface RedeemGiftCardInput {
  code: string
  amount: string
  orderId?: string | null
  reference?: string | null
}

export interface RedeemGiftCardResult {
  cardId: string
  code: string
  customerId: string | null
  amount: string
  balanceAfter: string
}

// Look up and validate a card without mutating it — used by the POS tender pad
// to show the available balance before the cashier commits.
export async function assertRedeemableCard(
  tenantId: string,
  code: string,
  client: PrismaClientLike = prisma,
) {
  const card = await growthRepo.findGiftCardByCode(tenantId, code, client)
  if (!card) {
    throw new NotFoundError('Gift card not found')
  }
  if (card.status !== 'ACTIVE') {
    throw new ValidationError(`Card is ${card.status.toLowerCase()}`)
  }
  if (card.expiresAt && card.expiresAt < new Date()) {
    throw new ValidationError('Card has expired')
  }
  return card
}

// Redeem inside a caller-owned transaction. POS checkout uses this so the card
// debit commits (or rolls back) atomically with the sale.
export async function redeemGiftCardInTx(
  tx: PrismaClientLike,
  tenantId: string,
  actorProfileId: string | null,
  input: RedeemGiftCardInput,
): Promise<RedeemGiftCardResult> {
  if (!isPositive(input.amount)) {
    throw new ValidationError('Redeem amount must be positive')
  }
  const card = await assertRedeemableCard(tenantId, input.code, tx)

  const result = await growthRepo.adjustGiftCardBalance(
    tenantId,
    card.id,
    dec(input.amount).negated().toString(),
    tx,
  )
  if (!result) {
    throw new ValidationError('Insufficient card balance')
  }

  await growthRepo.recordGiftCardTxn(
    tenantId,
    {
      giftCardId: card.id,
      kind: 'REDEEM',
      amount: input.amount,
      balanceAfter: result.balanceAfter,
      orderId: input.orderId ?? null,
      reference: input.reference ?? null,
    },
    tx,
  )

  await appendDomainEvent(tx, {
    tenantId,
    eventType: 'restaurant_gift_card.redeemed',
    aggregateType: 'restaurant_gift_card',
    aggregateId: card.id,
    customerId: card.customerId,
    actorProfileId,
    payload: {
      cardId: card.id,
      amount: input.amount,
      balanceAfter: result.balanceAfter,
    },
  })

  return {
    cardId: card.id,
    code: card.code,
    customerId: card.customerId,
    amount: input.amount,
    balanceAfter: result.balanceAfter,
  }
}

// Standalone redemption (opens its own transaction). Fails when the balance is
// insufficient.
export async function redeemGiftCard(
  context: CurrentUserContext,
  tenantId: string,
  input: RedeemGiftCardInput,
) {
  const result = await prisma.$transaction((tx) =>
    redeemGiftCardInTx(tx, tenantId, context.profileId, input),
  )
  return { cardId: result.cardId, balanceAfter: result.balanceAfter }
}

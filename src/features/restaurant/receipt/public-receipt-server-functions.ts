import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import { getPublicReceipt } from '#/server/restaurant/orders/public-receipt-service'

// ⚠️ DELIBERATE EXCEPTION to the guard-chain rule in CLAUDE.md.
//
// This is the ONLY unauthenticated server function in the codebase. It backs
// the public /receipt/$token page — the "go green" digital receipt a guest
// opens by scanning the QR on their invoice. There is no session to validate:
// the token itself is the entire authorization. Safety rests on three
// properties, all enforced in public-receipt-service.ts:
//   1. tokens are 24 random bytes (base64url), minted only when a guest opts
//      into a paperless receipt — unguessable, not enumerable;
//   2. every failure mode returns null (no oracle for probing);
//   3. the returned document is a display-only projection built with isPublic
//      — no tenant ids, profile ids, or staff names ever cross this boundary.
//
// Do NOT add tenant-scoped data to this function, and do not copy this pattern
// for any other endpoint without a security review.

export const getPublicReceiptServerFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ token: z.string().min(20).max(200) }))
  .handler(async ({ data }) => getPublicReceipt(data.token))

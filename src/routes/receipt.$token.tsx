import { createFileRoute } from '@tanstack/react-router'
import { PublicReceiptView } from '#/features/restaurant/receipt/public-receipt-view'

// PUBLIC route — deliberately outside the authenticated /_app group. The
// opaque token in the URL is the entire authorization; see
// public-receipt-server-functions.ts for the security rationale.

export const Route = createFileRoute('/receipt/$token')({
  component: PublicReceiptPage,
})

function PublicReceiptPage() {
  const { token } = Route.useParams()
  return <PublicReceiptView token={token} />
}

import { createFileRoute } from '@tanstack/react-router'
import { SellWorkspace } from '#/features/pos/sell/sell-workspace'

// The till lives under `_app` so it inherits the authentication and tenant
// redirects, but renders as a fixed full-screen layer with no sidebar: a cashier
// facing a queue should see the basket and nothing else.

export const Route = createFileRoute('/_app/sell')({
  component: SellPage,
})

function SellPage() {
  return <SellWorkspace />
}

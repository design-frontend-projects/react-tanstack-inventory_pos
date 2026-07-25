'use client'

import { getAccessToken } from '#/features/auth/browser-auth'

// Shared plumbing for the platform query hooks. Unlike tenant modules there is
// no tenantId in the payload — platform access is resolved server-side from the
// caller's plat_users row.

export async function requirePlatformAccessToken(): Promise<string> {
  const accessToken = await getAccessToken()
  if (!accessToken) {
    throw new Error('You must be signed in to use Platform Administration.')
  }
  return accessToken
}

export async function platformPayload() {
  return { accessToken: await requirePlatformAccessToken() }
}

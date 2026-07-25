"use client"

import { getSupabaseBrowserClient } from '#/lib/supabase/client'

// Fire-and-forget login-history recording (platform Security Center). Loaded
// lazily so the auth module stays light, and swallowed on failure — auth must
// never fail because history recording did.
function recordLoginEvent(
  accessToken: string | null | undefined,
  eventType: 'sign_in' | 'sign_out',
) {
  if (!accessToken) {
    return
  }

  void import('#/features/platform/insight-server-functions')
    .then(({ recordLoginEventServerFn }) =>
      recordLoginEventServerFn({
        data: {
          accessToken,
          input: {
            eventType,
            userAgent:
              typeof navigator === 'undefined' ? null : navigator.userAgent,
          },
        },
      }),
    )
    .catch(() => {
      // Login history is best-effort.
    })
}

export async function getAccessToken() {
  const supabase = getSupabaseBrowserClient()
  const {
    data: { session },
  } = await supabase.auth.getSession()

  return session?.access_token ?? null
}

export async function getSupabaseUser() {
  const supabase = getSupabaseBrowserClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  return user
}

export async function requestSignInOtp(email: string) {
  const supabase = getSupabaseBrowserClient()

  // Hosted Supabase projects need the Magic Link email template to branch on
  // auth_flow so sign-in renders {{ .Token }} while onboarding keeps links.
  return supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: false,
      data: {
        auth_flow: 'sign_in',
        auth_delivery: 'otp',
      },
    },
  })
}

export async function verifySignInOtp(email: string, token: string) {
  const supabase = getSupabaseBrowserClient()
  const result = await supabase.auth.verifyOtp({
    email,
    token,
    type: 'email',
  })

  if (!result.error) {
    recordLoginEvent(result.data.session?.access_token, 'sign_in')
  }

  return result
}

export async function signOut() {
  const supabase = getSupabaseBrowserClient()
  const {
    data: { session },
  } = await supabase.auth.getSession()
  recordLoginEvent(session?.access_token, 'sign_out')

  return supabase.auth.signOut()
}

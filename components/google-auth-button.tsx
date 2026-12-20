"use client"

import Image from "next/image"
import { useState } from "react"
import { authClient } from "@/lib/auth/client"

export function GoogleAuthButton({ enabled, failed, link = false, errorPath, destination }: {
  enabled: boolean; failed: boolean; link?: boolean; errorPath: string; destination: string
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(failed)

  async function continueWithGoogle() {
    setPending(true)
    setError(false)
    const failure = new URL(errorPath, window.location.origin)
    failure.searchParams.set("googleError", "1")
    const options = {
      provider: "google" as const,
      callbackURL: new URL(destination, window.location.origin).href,
      errorCallbackURL: failure.href,
      disableRedirect: true,
    }
    try {
      const result = link ? await authClient.linkSocial(options) : await authClient.signIn.social(options)
      const redirect = result.data?.url ? new URL(result.data.url) : null
      if (result.error || redirect?.origin !== "https://accounts.google.com") throw new Error()
      window.location.assign(redirect.href)
    } catch {
      setError(true)
      setPending(false)
    }
  }

  return <>
    {enabled && <button type="button" className="action google-auth-button" onClick={continueWithGoogle} disabled={pending}>
      <Image src="/google-g.png" width={18} height={18} alt="" unoptimized />
      {pending ? "Connecting to Google…" : link ? "Link Google account" : "Continue with Google"}
    </button>}
    {error && <p className="form-error" role="alert">
      {link ? "Couldn’t link Google. Use the Google account with the same email address."
        : "Couldn’t continue with Google. Try again or use your email and password. You can link Google from your account after signing in."}
    </p>}
  </>
}

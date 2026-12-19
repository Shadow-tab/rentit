"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { authClient } from "@/lib/auth/client"

export function SignOutButton() {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)

  async function signOut() {
    setPending(true)
    setFailed(false)
    try {
      const { error } = await authClient.signOut()
      if (error) throw error
      router.replace("/sign-in")
      router.refresh()
    } catch {
      setFailed(true)
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="space-y-2">
      <Button type="button" variant="outline" className="min-h-11 px-4" disabled={pending} onClick={signOut}>{pending ? "Signing out…" : "Sign out"}</Button>
      {failed && <p role="alert" className="text-sm text-destructive">Couldn’t sign out. Try again.</p>}
    </div>
  )
}

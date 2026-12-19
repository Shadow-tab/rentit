"use client"

import { Heart } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"

export function FavoriteButton({ id, initialSaved, signedIn, name }: { id: string; initialSaved: boolean; signedIn: boolean; name: string }) {
  const router = useRouter()
  const [saved, setSaved] = useState(initialSaved)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)

  if (!signedIn) return (
    <Link className="favorite-button" aria-label={`Sign in to save ${name}`} href={`/sign-in?next=/listings/${id}`}>
      <Heart size={19} aria-hidden="true" />
    </Link>
  )

  async function toggle() {
    setBusy(true)
    setError(false)
    try {
      const response = await fetch(`/api/favorites/${id}`, { method: saved ? "DELETE" : "PUT" })
      if (!response.ok) throw new Error()
      setSaved(!saved)
      router.refresh()
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  return <>
    <button type="button" className="favorite-button" onClick={toggle} aria-pressed={saved} aria-label={`Save ${name}`} disabled={busy}>
      <Heart size={19} className={saved ? "fill-current" : undefined} aria-hidden="true" />
    </button>
    {error && <span className="favorite-error" role="alert">Couldn’t update saved items.</span>}
  </>
}

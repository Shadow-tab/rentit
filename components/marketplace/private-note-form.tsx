"use client"

import { useRouter } from "next/navigation"
import { useState, type FormEvent } from "react"

export function PrivateNoteForm({ path, field, label, button, maxLength }: {
  path: string; field: string; label: string; button: string; maxLength: number
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState("")

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setError("")
    try {
      const response = await fetch(path, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ [field]: data.get(field) }),
      })
      if (!response.ok) throw new Error((await response.json()).error)
      setSaved(true)
      router.refresh()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Couldn’t save your note.")
    } finally { setBusy(false) }
  }

  if (saved) return <p role="status">Recorded.</p>
  return <form className="listing-form" onSubmit={send}>
    <label className="field"><span>{label}</span><textarea name={field} rows={3} minLength={5} maxLength={maxLength} required /></label>
    <button className="action action-outline" disabled={busy}>{button}</button>
    {error && <p className="form-error" role="alert">{error}</p>}
  </form>
}

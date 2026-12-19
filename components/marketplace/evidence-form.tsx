"use client"
import { useRouter } from "next/navigation"
import { useState, type FormEvent } from "react"

export function EvidenceForm({ id, purpose }: { id: string; purpose: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState({ error: false, message: "" })
  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    setBusy(true)
    try {
      const response = await fetch(`/api/bookings/${id}/evidence`, { method: "POST", body: new FormData(form) })
      if (!response.ok) throw new Error((await response.json()).error)
      form.reset()
      setFeedback({ error: false, message: "Private photo attached." })
      router.refresh()
    } catch (error) {
      setFeedback({ error: true, message: error instanceof Error ? error.message : "Couldn’t attach the photo." })
    } finally { setBusy(false) }
  }
  return <form className="listing-form" onSubmit={upload}>
    <input type="hidden" name="purpose" value={purpose} />
    <label className="field"><span>Optional private equipment photo</span><input name="photo" type="file" required accept="image/jpeg,image/png,image/webp" /></label>
    <p className="muted-copy">Show equipment condition only. Keep faces and personal documents out of the photo.</p>
    <button className="action action-outline" disabled={busy}>Attach private photo</button>
    {feedback.message && <p role={feedback.error ? "alert" : "status"}>{feedback.message}</p>}
  </form>
}

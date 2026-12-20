"use client"
import { useRouter } from "next/navigation"
import { useId, useState, type FormEvent } from "react"

export function DisputeResolution({ id, disputeId, prior }: { id: string; disputeId?: string; prior: string | null }) {
  const router = useRouter()
  const input = useId()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  async function resolve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    const data = new FormData(event.currentTarget)
    try {
      const response = await fetch(`/api/bookings/${id}/resolution`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...Object.fromEntries(data), disputeId }),
      })
      if (!response.ok) throw new Error((await response.json()).error)
      router.refresh()
    } catch (error) { setMessage(error instanceof Error ? error.message : "Couldn’t resolve the dispute.") }
    finally { setBusy(false) }
  }
  return <form className="listing-form" onSubmit={resolve}>
    <div className="field"><label htmlFor={input}>Outcome</label><select id={input} name="status">
      <option value="RESUME">Resume rental</option>
      {prior === "RETURNED" && <option value="COMPLETED">Close returned rental</option>}
      {(prior === "DEPOSIT_RECORDED" || prior === "ACCEPTED") && <option value="CANCELLED">Cancel before pickup</option>}
    </select></div>
    <label className="field"><span>Decision reason</span><textarea name="reason" rows={2} minLength={5} maxLength={2000} required /></label>
    <button className="action action-primary" disabled={busy}>Record decision</button>
    {message && <p role="alert" className="form-error">{message}</p>}
  </form>
}

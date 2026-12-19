"use client"

import { useRouter } from "next/navigation"
import { useId, useState } from "react"

const labels: Record<string, string> = {
  ACCEPTED: "Accept", REJECTED: "Reject", CANCELLED: "Cancel booking",
  DEPOSIT_RECORDED: "Record deposit", PICKED_UP: "Confirm pickup", RETURNED: "Confirm return",
  COMPLETED: "Complete rental", DISPUTED: "Open dispute",
}

export function BookingActions({ id, actions }: { id: string; actions: string[] }) {
  const router = useRouter()
  const control = useId()
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState("")
  const [failed, setFailed] = useState(false)
  const [status, setStatus] = useState("")
  const [method, setMethod] = useState("DIRECT_ARRANGEMENT")
  const [reason, setReason] = useState("")

  if (!actions.length) return null

  async function update(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setMessage("")
    setFailed(false)
    try {
      const body = status === "DEPOSIT_RECORDED" ? { status, method } : status === "DISPUTED" ? { status, reason } : { status }
      const response = await fetch(`/api/bookings/${id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      })
      if (!response.ok) throw new Error((await response.json()).error)
      setStatus("")
      setMessage("Booking updated.")
      router.refresh()
    } catch (error) {
      setFailed(true)
      setMessage(error instanceof Error ? error.message : "Couldn’t update the booking.")
    } finally {
      setPending(false)
    }
  }

  return <form className="booking-actions" onSubmit={update}>
    <div className="field"><label htmlFor={control}>Booking action</label><select id={control} required value={status} onChange={(event) => setStatus(event.target.value)}><option value="">Choose an action</option>{actions.map((action) => <option key={action} value={action}>{labels[action]}</option>)}</select></div>
    {status === "DEPOSIT_RECORDED" && <div className="field"><label htmlFor={`${control}-method`}>Deposit arrangement</label><select id={`${control}-method`} value={method} onChange={(event) => setMethod(event.target.value)}><option value="DIRECT_ARRANGEMENT">Arranged directly</option><option value="SIMULATED">Simulated record</option></select></div>}
    {status === "DISPUTED" && <label className="field"><span>Reason</span><textarea rows={2} required maxLength={2000} value={reason} onChange={(event) => setReason(event.target.value)} /></label>}
    <button className="action action-outline" disabled={!status || pending}>{pending ? "Updating…" : "Apply action"}</button>
    {message && <p role={failed ? "alert" : "status"} className={failed ? "form-error" : "muted-copy"}>{message}</p>}
  </form>
}

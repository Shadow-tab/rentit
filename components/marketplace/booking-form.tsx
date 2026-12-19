"use client"

import { CalendarDays } from "lucide-react"
import Link from "next/link"
import { useState, type FormEvent } from "react"
import { rupees } from "@/lib/marketplace/presentation"

type Props = {
  id: string
  rate: number
  deposit: number
  today: string
  blocked: { start: string; end: string }[]
}

export function BookingForm({ id, rate, deposit, today, blocked }: Props) {
  const [start, setStart] = useState("")
  const [end, setEnd] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [submitted, setSubmitted] = useState(false)
  const days = start && end ? (Date.parse(end) - Date.parse(start)) / 86400000 : 0
  const conflict = days > 0 && blocked.some((range) => start < range.end && end > range.start)

  async function request(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError("")
    if (days <= 0 || conflict) return
    setBusy(true)
    try {
      const response = await fetch("/api/bookings", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId: id, startDate: start, endDate: end }),
      })
      if (!response.ok) { setError((await response.json()).error ?? "Couldn’t send the request."); return }
      setSubmitted(true)
    } catch {
      setError("Couldn’t send the request. Try again.")
    } finally {
      setBusy(false)
    }
  }

  if (submitted) return <div className="booking-success" role="status"><strong>Request sent</strong><p>The owner still needs to accept your dates.</p><Link href="/bookings" className="text-action">View bookings</Link></div>

  return (
    <form className="booking-form" onSubmit={request}>
      <div className="form-row">
        <label className="field"><span>Pickup date</span><input type="date" required min={today} value={start} onChange={(event) => setStart(event.target.value)} /></label>
        <label className="field"><span>Return date</span><input type="date" required min={start || today} value={end} onChange={(event) => setEnd(event.target.value)} /></label>
      </div>
      <div className="estimate" aria-live="polite">
        {days > 0 ? <><span>Rental estimate · {days} {days === 1 ? "day" : "days"}</span><strong>{rupees(days * rate)}</strong></> : <span>Choose dates for a rental estimate.</span>}
      </div>
      <p className="muted-copy">Security deposit: {rupees(deposit)}, arranged directly with the owner. No online payment.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      {conflict && <p className="form-error" role="status">These dates overlap an existing reservation.</p>}
      {start && end && days <= 0 && <p className="form-error" role="status">Return must be after pickup.</p>}
      <button className="action action-primary" disabled={busy || days <= 0 || conflict}><CalendarDays size={18} aria-hidden="true" />{busy ? "Sending…" : "Request rental"}</button>
    </form>
  )
}

"use client"

import { CalendarDays } from "lucide-react"
import Link from "next/link"
import { useState, type FormEvent } from "react"
import type { DepositMode, rentalPrice } from "@/lib/marketplace/rental-pricing"
import { RentalTotals } from "./rental-totals"

type Props = { id: string; today: string; blocked: { start: string; end: string }[] }

export function BookingForm({ id, today, blocked }: Props) {
  const [start, setStart] = useState("")
  const [end, setEnd] = useState("")
  const [method, setMethod] = useState<DepositMode>("DIRECT_ARRANGEMENT")
  const [price, setPrice] = useState<(ReturnType<typeof rentalPrice> & { version: string }) | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [booking, setBooking] = useState("")
  const days = start && end ? (Date.parse(end) - Date.parse(start)) / 86400000 : 0
  const conflict = days > 0 && blocked.some((range) => start < range.end && end > range.start)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError("")
    setBusy(true)
    try {
      const response = await fetch(price ? "/api/bookings" : "/api/bookings/quote", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId: id, startDate: start, endDate: end, method, quoteVersion: price?.version }),
      })
      const result = await response.json()
      if (!response.ok) {
        setError(result.error ?? "Couldn’t process the request.")
        setPrice(null)
      } else if (price) {
        setBooking(result.id)
      } else setPrice(result)
    } catch {
      setError("Couldn’t process the request. Try again.")
    } finally { setBusy(false) }
  }

  if (booking) return <div className="booking-success" role="status"><strong>Request sent</strong><p>The owner still needs to accept your dates.</p><Link href={`/bookings/${booking}`} className="text-action">View booking</Link></div>

  return <form className="booking-form" onSubmit={submit}>
    <div className="form-row">
      <label className="field"><span>Pickup date</span><input type="date" required min={today} value={start} disabled={busy} onChange={(event) => { setStart(event.target.value); setPrice(null) }} /></label>
      <label className="field"><span>Return date</span><input type="date" required min={start || today} value={end} disabled={busy} onChange={(event) => { setEnd(event.target.value); setPrice(null) }} /></label>
    </div>
    <div className="field"><label htmlFor="deposit-mode">Deposit arrangement</label>
      <select id="deposit-mode" value={method} disabled={busy} onChange={(event) => { setMethod(event.target.value as DepositMode); setPrice(null) }}>
        <option value="DIRECT_ARRANGEMENT">Direct owner arrangement</option>
        <option value="SIMULATED">Simulated Rent!t deposit · demo</option>
      </select>
    </div>
    <p className="muted-copy">{method === "SIMULATED" ? "Demo only. No money moves and no funds are held." : "Arrange the deposit directly. Rent!t does not hold or guarantee funds."}</p>
    {price && <div className="checkout-quote" aria-live="polite"><h3>Review your rental</h3><p className="muted-copy">{start} to {end} · return date excluded</p><RentalTotals price={price} /></div>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {conflict && <p className="form-error" role="status">These dates overlap an unavailable period.</p>}
    {start && end && (days <= 0 || days > 365) && <p className="form-error">Choose a rental of 1 to 365 days.</p>}
    <button className="action action-primary" disabled={busy || days <= 0 || days > 365 || conflict}>
      <CalendarDays size={18} aria-hidden="true" />{busy ? "Checking…" : price ? "Send booking request" : "Review checkout"}
    </button>
  </form>
}

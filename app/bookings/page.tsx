import Link from "next/link"
import { redirect } from "next/navigation"
import { AccessError } from "@/lib/auth/access"
import { listMyBookings } from "@/lib/marketplace/bookings"
import { rupees } from "@/lib/marketplace/presentation"
import { BookingActions } from "@/components/marketplace/booking-actions"

export const metadata = { title: "Your bookings" }

export default async function BookingsPage() {
  const bookings = await listMyBookings().catch((error) => {
    if (error instanceof AccessError && error.status === 401) redirect("/sign-in?next=/bookings")
    throw error
  })
  return <main className="shell inner-page narrow-page">
    <header className="page-heading"><h1>Your bookings</h1><p>Manage rental requests you sent or received.</p></header>
    {bookings.length ? <div className="booking-list">{bookings.map((item) => (
      <article className="panel booking-entry" key={item.id}>
        <div className="booking-entry-heading"><h2><Link href={`/listings/${item.listingId}`}>{item.title}</Link></h2><span>{item.status.toLowerCase().replaceAll("_", " ")}</span></div>
        <p className="muted-copy">{item.role === "owner" ? "Request received" : "Request sent"} · {item.startDate} to {item.endDate}</p>
        <p className="muted-copy">{rupees(item.dailyRateMinor)} / day · Deposit {rupees(item.depositMinor)}</p>
        <BookingActions id={item.id} actions={item.actions} />
      </article>
    ))}</div> : <div className="empty-panel"><h2>No bookings yet</h2><p>When you send or receive a rental request, it’ll appear here.</p><Link href="/explore" className="action action-primary">Explore rentals</Link></div>}
  </main>
}

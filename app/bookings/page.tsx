import Link from "next/link"
import { redirect } from "next/navigation"
import { AccessError } from "@/lib/auth/access"
import { listMyBookings } from "@/lib/marketplace/bookings"
import { rupees } from "@/lib/marketplace/presentation"

export const metadata = { title: "Your bookings" }

export default async function BookingsPage({ searchParams }: PageProps<"/bookings">) {
  const role = (await searchParams).role
  const bookings = await listMyBookings().catch((error) => {
    if (error instanceof AccessError && error.status === 401) redirect("/sign-in?next=/bookings")
    throw error
  })
  const visible = role === "renter" || role === "owner" ? bookings.filter((booking) => booking.role === role) : bookings
  return <main className="shell inner-page narrow-page">
    <header className="page-heading"><h1>Your bookings</h1><p>Manage rental requests you sent or received.</p></header>
    <nav className="owner-actions mb-4" aria-label="Booking views">
      <Link className="action action-outline" href="/bookings" aria-current={role !== "renter" && role !== "owner" ? "page" : undefined}>All</Link>
      <Link className="action action-outline" href="/bookings?role=renter" aria-current={role === "renter" ? "page" : undefined}>Renting</Link>
      <Link className="action action-outline" href="/bookings?role=owner" aria-current={role === "owner" ? "page" : undefined}>Lending</Link>
    </nav>
    {visible.length ? <div className="booking-list">{visible.map((item) => (
      <article className="panel booking-entry" key={item.id}>
        <div className="booking-entry-heading"><h2><Link href={`/listings/${item.listingId}`}>{item.title}</Link></h2><span>{item.status.toLowerCase().replaceAll("_", " ")}</span></div>
        <p className="muted-copy">{item.role === "owner" ? "Request received" : "Request sent"} · {item.startDate} to {item.endDate}</p>
        <p className="muted-copy">{rupees(item.dailyRateMinor)} / day · Deposit {rupees(item.depositMinor)}</p>
        <p className="muted-copy">{item.terms === "SIMULATED" ? "Simulated deposit · demo" : "Direct owner arrangement"}</p>
        <Link className="text-action" href={`/bookings/${item.id}`}>View rental and next steps</Link>
      </article>
    ))}</div> : <div className="empty-panel"><h2>No bookings yet</h2><p>When you send or receive a rental request, it’ll appear here.</p><Link href="/explore" className="action action-primary">Explore rentals</Link></div>}
  </main>
}

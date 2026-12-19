import { notFound } from "next/navigation"
import { AccessError } from "@/lib/auth/access"
import { disputeQueue } from "@/lib/marketplace/bookings"
import { DisputeResolution } from "@/components/marketplace/dispute-resolution"

export default async function DisputesPage() {
  const queue = await disputeQueue().catch((error) => {
    if (error instanceof AccessError) notFound()
    throw error
  })
  return <main className="shell inner-page narrow-page">
    <header className="page-heading"><h1>Open rental disputes</h1></header>
    {queue.length ? <div className="booking-list">{queue.map((item) => <article className="panel owner-controls" key={item.bookingId}>
      <h2>{item.title}</h2><p>{item.category ?? "Other"} · {item.reason}</p><p className="muted-copy">Booking reference {item.bookingId}</p>
      {item.evidence.map(({ id, purpose }) => <a key={id} className="text-action" href={`/api/bookings/${item.bookingId}/evidence/${id}`}>View private {purpose.toLowerCase()} photo</a>)}
      <DisputeResolution id={item.bookingId} prior={item.priorStatus} />
    </article>)}</div> : <div className="empty-panel"><h2>No open disputes</h2></div>}
  </main>
}

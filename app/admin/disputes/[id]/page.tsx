import Link from "next/link"
import { notFound } from "next/navigation"
import { adminDispute } from "@/lib/admin/data"
import { DisputeResolution } from "@/components/marketplace/dispute-resolution"
import { RentalTotals } from "@/components/marketplace/rental-totals"

const time = new Intl.DateTimeFormat("en-PK", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi" })
const readable = (value: string) => value.toLowerCase().replaceAll("_", " ")

export default async function CasePage({ params }: PageProps<"/admin/disputes/[id]">) {
  const item = await adminDispute((await params).id)
  if (!item) notFound()
  const { dispute, booking, ledger, statements, evidence, events, handover, deposit, price } = item
  const mode = item.method ?? deposit?.method
  const simulated = mode === "SIMULATED"
  const party = (id: string) => id === booking.ownerId ? "Owner" : id === booking.renterId ? "Renter" : "Administrator"
  const depositEvents = ledger.filter(({ kind }) => kind.startsWith("DEPOSIT_") || kind === "RELEASE_ACK")
  return <main className="shell inner-page admin-page">
    <Link href="/admin/disputes" className="text-action back-link">All disputes</Link>
    <header className="page-heading"><h1>{item.title}</h1>
      <p className="admin-reference">Booking {booking.id} · {readable(dispute.status)} · {booking.startDate} to {booking.endDate}</p>
    </header>
    <div className="owner-dashboard-grid">
      <div className="owner-controls">
        <section className="panel owner-controls"><h2>Participant statements</h2>
          <p className="item-description"><strong>{party(dispute.openedBy)} · {dispute.category ?? "Other"}.</strong> {dispute.reason}</p>
          {statements.map((entry) => <p key={entry.id} className="item-description"><strong>{party(entry.actorId)}.</strong> {entry.statement}</p>)}
        </section>
        <section className="panel owner-controls"><h2>Handover and private evidence</h2>
          {handover.map((entry) => <p key={entry.id}>{readable(entry.kind)} confirmed · {time.format(entry.createdAt)}</p>)}
          {ledger.filter((entry) => entry.checklist).map((entry) => <p key={`${entry.actorId}/${entry.kind}`} className="item-description">
            {party(entry.actorId)} · {time.format(entry.createdAt)} · {entry.checklist}{entry.damage && ` · ${entry.damage}`}
          </p>)}
          {!handover.length && !ledger.some(({ checklist }) => checklist) && <p className="muted-copy">No handover confirmations recorded.</p>}
          {evidence.map(({ id, purpose }) => <a key={id} className="text-action" href={`/api/bookings/${booking.id}/evidence/${id}`}>View private {readable(purpose)} photo</a>)}
        </section>
        <section className="panel owner-controls"><h2>Resolution</h2>
          {dispute.status === "OPEN" ? <DisputeResolution id={booking.id} disputeId={dispute.id} prior={dispute.priorStatus} />
            : <p className="item-description">{dispute.resolutionReason ?? "Historical decision reason unavailable."}</p>}
        </section>
      </div>
      <div className="owner-controls">
        <section className="panel owner-controls"><h2>Deposit status</h2>
          <p>{simulated ? "Simulated deposit · demo only" : mode ? "Direct owner arrangement" : "Arrangement unrecorded"}</p>
          <p className="muted-copy">{dispute.status === "OPEN" ? "Resolution on hold" : depositEvents.some(({ kind }) => kind === "DEPOSIT_RELEASED") ? "Release recorded" : deposit ? "Deposit recorded" : "Receipt pending"}</p>
          <RentalTotals price={price} />
          {depositEvents.length > 0 && <ol className="owner-rows">{depositEvents.map((event) => <li key={`${event.actorId}/${event.kind}`}>
            <span>{simulated ? "Simulated · " : ""}{readable(event.kind)} · {party(event.actorId)}</span><time>{time.format(event.createdAt)}</time>
          </li>)}</ol>}
        </section>
        <section className="panel owner-controls"><h2>Rental timeline</h2>
          <ol className="owner-rows">{events.map((event, index) => <li key={index}>
            <span>{simulated && event.status === "DEPOSIT_RECORDED" ? "Simulated · " : ""}{readable(event.status)}</span><time>{time.format(event.createdAt)}</time>
          </li>)}</ol>
        </section>
      </div>
    </div>
  </main>
}

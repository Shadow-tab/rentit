import { PrivateNoteForm } from "@/components/marketplace/private-note-form"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { z } from "zod"
import { getSession } from "@/lib/auth/access"
import { BookingError, rentalDetail } from "@/lib/marketplace/bookings"
import { RentalControls } from "@/components/marketplace/rental-controls"
import { EvidenceForm } from "@/components/marketplace/evidence-form"
import { RentalTotals } from "@/components/marketplace/rental-totals"

const format = (value: string) => value.toLowerCase().replaceAll("_", " ")
const time = new Intl.DateTimeFormat("en-PK", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi" })

export default async function BookingDetail({ params }: PageProps<"/bookings/[id]">) {
  if (!await getSession()) redirect("/sign-in?next=/bookings")
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const detail = await rentalDetail(id).catch((error) => {
    if (error instanceof BookingError && error.status === 404) notFound()
    throw error
  })
  const { booking, listing, actions, events, price, disputes, evidence, statements, owner, viewerId, method } = detail
  const simulated = method === "SIMULATED"

  const actionNames: Record<string, string> = {
    DEPOSIT_COMMITTED: "Deposit agreed",
    DEPOSIT_ACK: "Deposit acknowledged",
    DEPOSIT_RECEIVED: simulated ? "Simulated deposit recorded" : "Direct receipt recorded",
    PICKUP_ACK: "Pickup acknowledged",
    RETURN_ACK: "Return acknowledged",
    RELEASE_ACK: "Deposit resolution acknowledged",
    DEPOSIT_RELEASED: simulated ? "Simulated deposit released" : "Direct deposit return recorded",
    DEPOSIT_ADMIN_DECISION: "Administrator decision recorded",
  }
  const timeline = [
    ...events.map((event) => ({ label: format(event.status), at: event.createdAt, order: event.status === "REQUESTED" ? 0 : 3 })),
    ...actions.map((entry) => {
      const party = entry.actorId === booking.ownerId ? "owner" : entry.actorId === booking.renterId ? "renter" : "administrator"
      const acknowledgement = entry.kind.endsWith("_ACK")
      const label = actionNames[entry.kind] ?? format(entry.kind)
      return { label: acknowledgement ? `${label} · ${party}` : label, at: entry.createdAt, order: acknowledgement ? 1 : 2 }
    }),
  ].sort((a, b) => a.at.getTime() - b.at.getTime() || a.order - b.order)

  return <main className="shell inner-page">
    <Link href="/bookings" className="text-action back-link">All bookings</Link>
    <header className="page-heading">
      <h1>{listing.title}</h1><p>{owner ? "Rental received" : "Rental requested"} · {format(booking.status)} · {booking.startDate} to {booking.endDate}</p>
    </header>
    <div className="owner-dashboard-grid">
      <div className="owner-controls">
        <RentalControls key={booking.status} id={id} status={booking.status} owner={owner} selfVerified={detail.selfVerified}
          bothVerified={detail.bothVerified} acknowledgements={actions.filter(({ actorId }) => actorId === viewerId).map(({ kind }) => kind)}
          depositAcknowledged={actions.some(({ kind }) => kind === "DEPOSIT_ACK")} caseExists={disputes.some(({ status }) => status === "OPEN")} simulated={simulated} />
        <section className="panel owner-controls"><h2>Handover details</h2>
          <p>Listed condition: {listing.condition ?? "Confirm at handover"}</p>
          <p>Included accessories: {listing.accessories || "Confirm with the owner"}</p>
          <p className="muted-copy">Demo verification: {detail.bothVerified ? "Both participants complete" : detail.selfVerified ? "You are complete; other participant pending" : "Your verification is pending"}</p>
          {actions.filter(({ checklist }) => checklist).map((entry) => <div key={`${entry.kind}/${entry.actorId}`} className="availability-message">
            <p>{entry.kind === "PICKUP_ACK" ? "Pickup" : "Return"} · {entry.actorId === viewerId ? "You" : "Other participant"} · {time.format(entry.createdAt)}</p>
            <p>{entry.checklist}{entry.damage && ` · ${entry.damage}`}</p>
          </div>)}
        </section>
        {["DEPOSIT_RECORDED", "PICKED_UP", "DISPUTED"].includes(booking.status) && <section className="panel owner-controls">
          <h2>Private condition evidence</h2><EvidenceForm id={id} purpose={booking.status === "DEPOSIT_RECORDED" ? "PICKUP" : booking.status === "PICKED_UP" ? "RETURN" : "DISPUTE"} />
        </section>}
        {!!evidence.length && <section className="panel owner-controls"><h2>Attached photos</h2>
          {evidence.map(({ id: fileId, purpose }) => <a key={fileId} className="text-action" href={`/api/bookings/${id}/evidence/${fileId}`}>View private {purpose.toLowerCase()} photo</a>)}
        </section>}
        {disputes.map((dispute) => <section key={dispute.id} className="panel owner-controls"><h2>Dispute · {format(dispute.status)}</h2>
          <p className="muted-copy">Booking reference {id}</p><p>{dispute.category ?? "Other"} · {dispute.reason}</p>
          {statements.filter((entry) => entry.disputeId === dispute.id).map((entry) => <p key={entry.id} className="item-description">
            {entry.actorId === viewerId ? "Your statement" : "Other participant’s statement"} · {entry.statement}
          </p>)}
          {dispute.status === "OPEN" && !statements.some((entry) => entry.disputeId === dispute.id && entry.actorId === viewerId) &&
            <PrivateNoteForm path={`/api/bookings/${id}/statement`} field="statement" label="Your statement" button="Record statement" maxLength={2000} />}
          {dispute.resolution && <p>Administrator decision: {dispute.resolution}</p>}
        </section>)}
      </div>
      <div className="owner-controls">
        <section className="panel owner-controls"><h2>Checkout record</h2>
          <p className="muted-copy">{simulated ? "Simulated deposit · demo only. No money is held or transferred." : "Direct owner arrangement. Rent!t does not hold or guarantee funds."}</p>
          <RentalTotals price={price} />
        </section>
        <section className="panel owner-controls"><h2>Rental timeline</h2>
          <ol className="owner-rows">{timeline.map(({ label, at }, index) => <li key={`${label}/${index}`}>
              <span>{label}</span><time dateTime={at.toISOString()}>{time.format(at)}</time>
            </li>)}</ol>
        </section>
      </div>
    </div>
  </main>
}

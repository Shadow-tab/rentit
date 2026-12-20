import Link from "next/link"
import { adminDisputes } from "@/lib/admin/data"

export const metadata = { title: "Dispute management" }

export default async function DisputesPage() {
  const queue = await adminDisputes()
  return <main className="shell inner-page admin-page">
    <header className="page-heading"><h1>Rental disputes</h1><p>Review cases, handover records and supporting evidence.</p></header>
    {queue.length ? <div className="admin-records">{queue.map((item) => <article className="panel owner-controls" key={item.id}>
      <div className="admin-record-heading"><h2>{item.title}</h2><strong>{item.status === "OPEN" ? "Open" : "Resolved"}</strong></div>
      <p>{item.category ?? "Other"}</p><p className="muted-copy admin-reference">Booking {item.bookingId}</p>
      <Link href={`/admin/disputes/${item.id}`} className="text-action">Review case</Link>
    </article>)}</div> : <div className="empty-panel"><h2>No disputes recorded</h2></div>}
  </main>
}

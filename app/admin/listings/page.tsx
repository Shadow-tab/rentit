import Link from "next/link"
import { adminInventory } from "@/lib/admin/data"
import { ModerationForm } from "@/components/admin/moderation-form"
import { AdminPagination, AdminSearch } from "@/components/admin/search"
import { photoSource } from "@/lib/marketplace/presentation"
import { ProductPhoto } from "@/components/marketplace/product-photo"

export const metadata = { title: "Listing moderation" }

export default async function ListingsPage({ searchParams }: PageProps<"/admin/listings">) {
  const { rows, reports, q, p, more } = await adminInventory(await searchParams)
  return <main className="shell inner-page admin-page">
    <header className="page-heading"><h1>Listings and reports</h1><p>Review public inventory, owner profiles and submitted reports.</p></header>
    <section className="panel owner-controls"><h2>Unreviewed reports</h2>
      {reports.length ? reports.map((report) => <details key={report.id}>
        <summary>{report.title}</summary>
        <p className="item-description">{report.reason}</p>
        <Link href={`/admin/listings?q=${encodeURIComponent(report.title)}`} className="text-action">Review listing</Link>
        <ModerationForm resource="reports" id={report.id} action="review" />
      </details>) : <p className="muted-copy">No unreviewed reports.</p>}
    </section>
    <AdminSearch path="/admin/listings" query={q} placeholder="Listing, owner or business" />
    <div className="admin-records">{rows.map((row) => <article className="panel owner-controls" key={row.id}>
      <div className="admin-record-heading"><h2>{row.title}</h2><strong>{row.moderatedAt ? "Restricted" : row.ownerRestricted ? "Owner restricted" : row.published ? "Published" : row.state === "ARCHIVED" ? "Archived" : "Paused"}</strong></div>
      {row.cover && photoSource(row.cover).startsWith("/equipment/") && <div className="admin-listing-photo"><ProductPhoto url={row.cover} alt={row.title} sizes="160px" /></div>}
      <p className="item-description">{row.description}</p>
      <p className="muted-copy">{row.category} · <Link className="text-action" href={`/admin/users?q=${encodeURIComponent(row.ownerName)}`}>{row.displayName ?? row.ownerName}</Link></p>
      {row.businessSlug && <Link className="text-action" href={`/business/${row.businessSlug}`}>{row.business}</Link>}
      <details><summary>{row.moderatedAt ? "Restore visibility" : "Restrict visibility"}</summary>
        <ModerationForm resource="listings" id={row.id} action={row.moderatedAt ? "restore" : "restrict"} />
      </details>
    </article>)}</div>
    {!rows.length && <div className="empty-panel">No matching listings.</div>}
    <AdminPagination path="/admin/listings" query={q} page={p} more={more} />
  </main>
}

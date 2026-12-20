import Link from "next/link"
import { redirect } from "next/navigation"
import { getSession } from "@/lib/auth/access"
import { BusinessForm } from "@/components/marketplace/business-form"
import { getCatalogOptions } from "@/lib/marketplace/catalog"
import { ownerDashboard } from "@/lib/marketplace/owner"
import { rupees } from "@/lib/marketplace/presentation"

export const metadata = { title: "Owner dashboard" }

export default async function OwnerPage() {
  if (!await getSession()) redirect("/sign-in?next=/owner")
  const [dashboard, options] = await Promise.all([ownerDashboard(), getCatalogOptions()])
  const { stats, inventory, drafts, companies } = dashboard
  const active = inventory.filter(({ published }) => published)
  const hidden = inventory.filter(({ published }) => !published)

  return <main className="shell inner-page">
    <header className="page-heading owner-heading"><div><h1>Owner dashboard</h1><p>Manage equipment, rental requests and public storefronts.</p></div>
      <Link href="/list" className="action action-primary">Create listing</Link>
    </header>
    <dl className="owner-stats">
      <div className="panel"><dt>Incoming requests</dt><dd>{stats.incoming}</dd></div>
      <div className="panel"><dt>Current rentals</dt><dd>{stats.current}</dd></div>
      <div className="panel"><dt>Completed rentals</dt><dd>{stats.completed}</dd></div>
      <div className="panel"><dt>Recorded rental earnings</dt><dd>{rupees(Number(stats.earnings))}</dd><p className="muted-copy">Completed rentals, excluding deposits</p></div>
    </dl>
    <div className="owner-dashboard-grid">
      <section className="panel owner-controls">
        <h2>Inventory</h2>
        <h3>Active listings</h3>
        {active.length ? <ul className="owner-rows">{active.map(({ id, title, moderatedAt }) => <li key={id}><Link className="text-action" href={`/owner/listings/${id}`}>{title}</Link>{moderatedAt && <span>Hidden by moderation</span>}</li>)}</ul> : <p className="muted-copy">No published listings yet.</p>}
        <h3>Draft listings</h3>
        {drafts.length ? <ul className="owner-rows">{drafts.map(({ id, data }) => <li key={id}><Link className="text-action" href={`/owner/listings/${id}`}>{typeof data.title === "string" && data.title ? data.title : "Untitled draft"}</Link></li>)}</ul> : <p className="muted-copy">No drafts yet.</p>}
        <h3>Paused and archived</h3>
        {hidden.length ? <ul className="owner-rows">{hidden.map(({ id, title, state }) => <li key={id}><Link className="text-action" href={`/owner/listings/${id}`}>{title}</Link><span>{state === "ARCHIVED" ? "Archived" : "Paused"}</span></li>)}</ul> : <p className="muted-copy">No paused or archived listings.</p>}
      </section>
      <section className="panel owner-controls">
        <h2>Rental activity</h2>
        {dashboard.activity.length ? <ul className="owner-rows">{dashboard.activity.map((booking) => <li key={booking.id}>
          <span>{booking.title} · {booking.startDate} to {booking.endDate}</span><span>{booking.status.toLowerCase().replaceAll("_", " ")}</span>
        </li>)}</ul> : <p className="muted-copy">No incoming or completed rentals yet.</p>}
        <Link className="text-action" href="/bookings">Manage rental requests</Link>
        <h2>Business profiles</h2>
        {companies.map((company) => <details key={company.id}><summary>{company.name}</summary>
          <Link className="text-action" href={`/business/${company.slug}`}>View storefront</Link>
          <BusinessForm places={options.places} company={company} />
        </details>)}
        <details><summary>Create a business profile</summary><BusinessForm places={options.places} /></details>
      </section>
    </div>
  </main>
}

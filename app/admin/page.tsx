import { adminOverview } from "@/lib/admin/data"

export const metadata = { title: "Administration" }

export default async function AdminPage() {
  const { stats, recent } = await adminOverview()
  const metrics = [
    ["Registered users", stats.users], ["Published listings", stats.listings],
    ["Active bookings", stats.active], ["Completed rentals", stats.completed],
    ["Open disputes", stats.disputes], ["Simulated deposit records", stats.simulated],
  ] as const

  return <main className="shell inner-page admin-page">
    <header className="page-heading"><h1>Administration</h1><p>Marketplace activity and moderation decisions.</p></header>
    <dl className="owner-stats admin-stats">{metrics.map(([label, count]) => <div className="panel admin-glass" key={label}>
      <dt>{label}</dt><dd>{Number(count)}</dd>
    </div>)}</dl>
    <section className="panel owner-controls"><h2>Recent administrative decisions</h2>
      {recent.length ? <ul className="owner-rows">{recent.map((entry) => <li key={entry.id} className="admin-audit-row">
        <div><strong>{entry.action.toLowerCase().replaceAll("_", " ")}</strong><p className="item-description">{entry.reason}</p>
          <p className="muted-copy">Reference {entry.subjectUserId ?? entry.entityId}</p></div>
        <time dateTime={entry.createdAt.toISOString()}>{entry.createdAt.toLocaleDateString("en-PK", { timeZone: "Asia/Karachi" })}</time>
      </li>)}</ul> : <p className="muted-copy">No administrative decisions recorded yet.</p>}
    </section>
  </main>
}

import { adminUsers } from "@/lib/admin/data"
import { ModerationForm } from "@/components/admin/moderation-form"
import { AdminPagination, AdminSearch } from "@/components/admin/search"

export const metadata = { title: "User moderation" }

export default async function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  const { rows, q, p, more } = await adminUsers(await searchParams)
  return <main className="shell inner-page admin-page">
    <header className="page-heading"><h1>Users and verification</h1><p>Review accounts and synthetic verification status.</p></header>
    <AdminSearch path="/admin/users" query={q} placeholder="Name or email" />
    <div className="admin-records">{rows.map((record) => <article className="panel owner-controls" key={record.id}>
      <div className="admin-record-heading"><h2>{record.name}</h2><strong>{record.admin ? "Administrator" : record.restrictedAt ? "Restricted" : "Active"}</strong></div>
      <p className="item-description">{record.email}</p>
      <dl className="admin-fields">
        <div><dt>Demo verification</dt><dd>{record.demoVerifiedAt ? "Completed (synthetic)" : "Pending"}</dd></div>
        <div><dt>Email verification</dt><dd>{record.emailVerified ? "Verified" : "Pending"}</dd></div>
        <div><dt>Profile</dt><dd>{record.ownerType?.toLowerCase() ?? "Individual"}</dd></div>
      </dl>
      {record.demoVerifiedAt && <p className="muted-copy">Synthetic record created {record.demoVerifiedAt.toLocaleDateString("en-PK", { timeZone: "Asia/Karachi" })}.</p>}
      {!record.admin && <details><summary>{record.restrictedAt ? "Restore access" : "Restrict access"}</summary>
        <ModerationForm resource="users" id={record.id} action={record.restrictedAt ? "restore" : "restrict"} />
      </details>}
    </article>)}</div>
    {!rows.length && <div className="empty-panel">No matching accounts.</div>}
    <AdminPagination path="/admin/users" query={q} page={p} more={more} />
  </main>
}

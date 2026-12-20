import Link from "next/link"
import { notFound } from "next/navigation"
import { AccessError, requireAdministrator } from "@/lib/auth/access"

export const dynamic = "force-dynamic"

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  try { await requireAdministrator() }
  catch (error) {
    if (error instanceof AccessError) notFound()
    throw error
  }
  return <>
    <nav className="shell admin-nav owner-actions" aria-label="Administration">
      <Link className="action action-outline" href="/admin">Overview</Link>
      <Link className="action action-outline" href="/admin/users">Users and verification</Link>
      <Link className="action action-outline" href="/admin/listings">Listings and reports</Link>
      <Link className="action action-outline" href="/admin/disputes">Disputes</Link>
    </nav>
    {children}
  </>
}

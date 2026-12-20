import { CalendarDays, Heart, Plus, UserRound } from "lucide-react"
import Link from "next/link"
import { eq } from "drizzle-orm"
import { db } from "@/lib/db"
import { profiles } from "@/lib/db/schema/people"
import { SignOutButton } from "@/components/sign-out-button"
import { isAdministrator, requirePageSession } from "@/lib/auth/access"

export const metadata = { title: "Your account" }

export default async function AccountPage() {
  const { user } = await requirePageSession()
  const [admin, [profile]] = await Promise.all([isAdministrator(user.id), db.select({ restrictedAt: profiles.restrictedAt }).from(profiles).where(eq(profiles.userId, user.id))])
  return (
    <main className="shell inner-page narrow-page">
      <header className="page-heading"><h1>Your account</h1><p>Manage your rentals and saved equipment.</p></header>
      {profile?.restrictedAt && <p className="availability-message mb-4">New marketplace activity is restricted. Existing rentals and disputes are still available.</p>}
      <section className="panel profile-summary">
        <div className="profile-avatar"><UserRound aria-hidden="true" /></div>
        <div><h2>{user.name}</h2><p>{user.email}</p></div>
        <SignOutButton />
      </section>
      <div className="profile-links">
        <Link href="/bookings" className="panel"><CalendarDays aria-hidden="true" /><span>Your bookings</span></Link>
        <Link href="/favorites" className="panel"><Heart aria-hidden="true" /><span>Saved rentals</span></Link>
        <Link href="/owner" className="panel"><Plus aria-hidden="true" /><span>Owner dashboard</span></Link>
        {admin && <Link href="/admin" className="panel">Administration</Link>}
      </div>
    </main>
  )
}

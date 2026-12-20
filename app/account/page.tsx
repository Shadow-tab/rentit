import { CalendarDays, Heart, Plus, UserRound } from "lucide-react"
import Link from "next/link"
import { and, eq } from "drizzle-orm"
import { db } from "@/lib/db"
import { account } from "@/lib/db/schema/auth"
import { googleSignInEnabled } from "@/lib/auth/server"
import { GoogleAuthButton } from "@/components/google-auth-button"
import { profiles } from "@/lib/db/schema/people"
import { SignOutButton } from "@/components/sign-out-button"
import { isAdministrator, requirePageSession } from "@/lib/auth/access"

export const metadata = { title: "Your account" }

export default async function AccountPage({ searchParams }: PageProps<"/account">) {
  const { user } = await requirePageSession()
  const [admin, [profile], [googleAccount], query] = await Promise.all([
    isAdministrator(user.id),
    db.select({ restrictedAt: profiles.restrictedAt }).from(profiles).where(eq(profiles.userId, user.id)),
    googleSignInEnabled ? db.select({ id: account.id }).from(account)
      .where(and(eq(account.userId, user.id), eq(account.providerId, "google"))).limit(1) : [],
    searchParams,
  ])
  return (
    <main className="shell inner-page narrow-page">
      <header className="page-heading"><h1>Your account</h1><p>Manage your rentals and saved equipment.</p></header>
      {profile?.restrictedAt && <p className="availability-message mb-4">New marketplace activity is restricted. Existing rentals and disputes are still available.</p>}
      <section className="panel profile-summary">
        <div className="profile-avatar"><UserRound aria-hidden="true" /></div>
        <div><h2>{user.name}</h2><p>{user.email}</p></div>
        <SignOutButton />
      </section>
      {((googleSignInEnabled && !googleAccount) || query.googleError === "1") && (
        <div className="mt-4">
          <GoogleAuthButton enabled={googleSignInEnabled && !googleAccount}
            failed={query.googleError === "1"} link errorPath="/account" destination="/account" />
        </div>
      )}
      <div className="profile-links">
        <Link href="/bookings" className="panel"><CalendarDays aria-hidden="true" /><span>Your bookings</span></Link>
        <Link href="/favorites" className="panel"><Heart aria-hidden="true" /><span>Saved rentals</span></Link>
        <Link href="/owner" className="panel"><Plus aria-hidden="true" /><span>Owner dashboard</span></Link>
        {admin && <Link href="/admin" className="panel">Administration</Link>}
      </div>
    </main>
  )
}

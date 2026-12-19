import Link from "next/link"

export default function NotFound() {
  return <main className="shell inner-page"><div className="empty-panel"><h1>Page unavailable</h1><p>This page or rental may no longer be available.</p><Link href="/explore" className="action action-primary">Explore rentals</Link></div></main>
}

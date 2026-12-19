import Link from "next/link"
import { getSession } from "@/lib/auth/access"
import { redirect } from "next/navigation"
import { listPublicListings } from "@/lib/marketplace/catalog"
import { marketplaceHref, readFilters, type Query } from "@/lib/marketplace/filters"
import { ListingCard } from "@/components/marketplace/listing-card"

export const metadata = { title: "Saved rentals" }

export default async function FavoritesPage({ searchParams }: { searchParams: Promise<Query> }) {
  const session = await getSession()
  if (!session) redirect("/sign-in?next=/favorites")
  const filters = readFilters({ page: (await searchParams).page })
  const { items, hasNext } = await listPublicListings(filters, { viewerId: session.user.id, savedOnly: true })
  return (
    <main className="shell inner-page">
      <header className="page-heading"><h1>Saved rentals</h1><p>Keep equipment you’re considering in one place.</p></header>
      {items.length ? <div className="listing-grid">{items.map((item) => <ListingCard key={item.id} item={item} signedIn />)}</div>
        : <div className="empty-panel"><h2>{filters.page > 1 ? "No more saved listings" : "Nothing saved yet"}</h2><Link className="action action-primary" href="/explore">Explore rentals</Link></div>}
      {(filters.page > 1 || hasNext) && <nav aria-label="Saved result pages" className="pagination">
        {filters.page > 1 && <Link className="action action-outline" href={marketplaceHref({}, { page: String(filters.page - 1) }, "/favorites")}>Previous</Link>}
        <span>Page {filters.page}</span>
        {hasNext && <Link className="action action-outline" href={marketplaceHref({}, { page: String(filters.page + 1) }, "/favorites")}>Next</Link>}
      </nav>}
    </main>
  )
}

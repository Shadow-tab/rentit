import { ArrowLeft, ArrowRight, Search, SlidersHorizontal } from "lucide-react"
import Link from "next/link"
import { getSession } from "@/lib/auth/access"
import { getCatalogOptions, listPublicListings } from "@/lib/marketplace/catalog"
import { marketplaceHref, readFilters, type Query } from "@/lib/marketplace/filters"
import { ListingCard } from "@/components/marketplace/listing-card"
import { LocationFields } from "@/components/marketplace/location-fields"

export const metadata = { title: "Explore rentals" }

export default async function ExplorePage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams
  const filters = readFilters(query)
  const [options, session] = await Promise.all([getCatalogOptions(), getSession()])
  const { items, hasNext } = filters.invalidPrice ? { items: [], hasNext: false } :
    await listPublicListings(filters, { viewerId: session?.user.id })
  const group = options.groups.find(({ slug }) => slug === filters.category)

  return (
    <main className="shell inner-page">
      <header className="page-heading"><h1>{group?.name ?? "Explore rentals"}</h1><p>Find equipment by neighborhood, category and daily rate.</p></header>
      <div className="explore-layout">
        <form action="/explore" className="filter-panel" role="search" aria-label="Filter rentals">
          <h2><SlidersHorizontal size={18} aria-hidden="true" /> Filters</h2>
          <label className="field"><span>Search equipment</span><input name="q" type="search" defaultValue={filters.q} maxLength={100} placeholder="Camera, drill…" /></label>
          <div className="filter-location"><LocationFields key={`${filters.city}/${filters.area}`} places={options.places} initialCity={filters.city} initialArea={filters.area} /></div>
          <div className="field"><label htmlFor="filter-category">Category</label><select id="filter-category" name="category" defaultValue={filters.category ?? ""}><option value="">All categories</option>{options.groups.map(({ id, slug, name, enabled }) => <option key={id} value={slug}>{name}{enabled ? "" : " (coming soon)"}</option>)}</select></div>
          <div className="filter-prices">
            <label className="field"><span>Min PKR/day</span><input name="min" type="number" min="0" step=".01" max="21474836.47" defaultValue={filters.min === undefined ? "" : filters.min / 100} /></label>
            <label className="field"><span>Max PKR/day</span><input name="max" type="number" min="0" step=".01" max="21474836.47" defaultValue={filters.max === undefined ? "" : filters.max / 100} /></label>
          </div>
          <div className="field"><label htmlFor="filter-sort">Sort by</label><select id="filter-sort" name="sort" defaultValue={filters.sort}><option value="newest">Newest</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option></select></div>
          <button className="action action-primary"><Search size={17} aria-hidden="true" /> Apply filters</button>
          <Link href="/explore" className="text-action">Clear filters</Link>
        </form>
        <section aria-label="Matching rentals" className="explore-results">
          {filters.invalidPrice ? <div className="empty-panel" role="alert"><h2>Check the price range</h2><p>Enter valid daily prices and keep the minimum below or equal to the maximum.</p></div>
            : group && !group.enabled ? <div className="empty-panel"><h2>Coming soon</h2><p>{group.name} are currently unavailable to book.</p><Link href="/explore" className="action action-outline">Browse equipment</Link></div>
            : items.length ? <><p className="results-count">{items.length} {items.length === 1 ? "listing" : "listings"} on this page</p><div className="listing-grid">{items.map((item) => <ListingCard key={item.id} item={item} signedIn={Boolean(session)} />)}</div></>
            : <div className="empty-panel"><Search size={26} aria-hidden="true" /><h2>No matching rentals</h2><p>Try a different search, price range or neighborhood.</p><Link href="/explore" className="action action-outline">Clear all filters</Link></div>}
          {(hasNext || filters.page > 1) && <nav className="pagination" aria-label="Results pages">
            {filters.page > 1 && <Link className="action action-outline" href={marketplaceHref(query, { page: String(filters.page - 1) })}><ArrowLeft size={16} aria-hidden="true" /> Previous</Link>}
            <span>Page {filters.page}</span>
            {hasNext && <Link className="action action-outline" href={marketplaceHref(query, { page: String(filters.page + 1) })}>Next <ArrowRight size={16} aria-hidden="true" /></Link>}
          </nav>}
        </section>
      </div>
    </main>
  )
}

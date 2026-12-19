import { ArrowRight, CalendarCheck, CarFront, MapPin, PackageCheck, Search } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { getSession } from "@/lib/auth/access"
import { getCatalogOptions, listPublicListings } from "@/lib/marketplace/catalog"
import { marketplaceHref, readFilters, type Query } from "@/lib/marketplace/filters"
import { CategoryLinks } from "@/components/marketplace/categories"
import { ListingCard } from "@/components/marketplace/listing-card"
import GlassSurface from "@/components/GlassSurface"
import SpotlightCard from "@/components/SpotlightCard"
import { LocationFields } from "@/components/marketplace/location-fields"

export default async function HomePage({ searchParams }: { searchParams: Promise<Query> }) {
  const filters = readFilters(await searchParams)
  const [options, session] = await Promise.all([getCatalogOptions(), getSession()])
  const nearby = await listPublicListings({ ...filters, page: 1 }, { limit: 4, viewerId: session?.user.id })
  const featured = filters.city || filters.area
    ? await listPublicListings(readFilters({ sort: "price-desc" }), { limit: 3, viewerId: session?.user.id })
    : null
  const locationQuery = { city: filters.city, area: filters.area }

  return (
    <main className="shell home-page">
      <section className="home-hero" aria-labelledby="home-heading">
        <div className="hero-content">
          <p className="hero-kicker"><MapPin size={17} aria-hidden="true" /> Islamabad &amp; Rawalpindi</p>
          <h1 id="home-heading">Need it?<br />Just <em>Rent!t.</em></h1>
          <p className="hero-description">Rent nearby. Own less. Find cameras, tools and everyday equipment in your neighborhood.</p>
          <div className="hero-actions">
            <Link href="/explore" className="action hero-primary">Explore rentals <ArrowRight size={17} aria-hidden="true" /></Link>
            <Link href="/list" className="action hero-secondary">List an item</Link>
          </div>
        </div>
        <div className="hero-photo">
          <Image src="/equipment/hero.webp" alt="Camera, cordless drill and portable generator in a violet studio" fill preload sizes="(max-width: 767px) 100vw, 680px" className="object-cover" />
        </div>
      </section>

      <form id="find-rentals" action="/explore" className="home-search" role="search" aria-label="Find nearby rentals">
        <label className="search-field search-query"><span>What do you need?</span><input name="q" placeholder="Try a camera or a power drill" maxLength={100} /></label>
        <LocationFields places={options.places} initialCity={filters.city} initialArea={filters.area} compact />
        <button className="action action-primary"><Search size={18} aria-hidden="true" /> Search</button>
      </form>
      <section className="home-section" aria-labelledby="category-heading">
        <div className="section-heading"><div><h2 id="category-heading">Browse categories</h2><p>Find the right gear for whatever you’re planning.</p></div><Link href={marketplaceHref(locationQuery)} className="text-action">All categories <ArrowRight size={17} aria-hidden="true" /></Link></div>
        <CategoryLinks groups={options.groups} query={locationQuery} />
      </section>
      <section className="home-section" aria-labelledby="nearby-heading">
        <div className="section-heading"><div><h2 id="nearby-heading">{featured ? "Rentals in your area" : "Featured equipment nearby"}</h2><p>{featured ? "Listings matching your selected location." : "Explore cameras, tools and equipment across the twin cities."}</p></div><Link href={marketplaceHref(locationQuery)} className="text-action">View rentals <ArrowRight size={17} aria-hidden="true" /></Link></div>
        {nearby.items.length ? <div className="listing-grid">{nearby.items.map((item) => <ListingCard key={item.id} item={item} signedIn={Boolean(session)} />)}</div> : <div className="empty-panel"><h3>No listings here yet</h3><p>Try a different neighborhood or add the first item.</p><Link className="action action-outline" href="/explore">Explore all rentals</Link></div>}
      </section>
      {featured && Boolean(featured.items.length) && <section className="home-section" aria-labelledby="featured-heading">
        <div className="section-heading"><h2 id="featured-heading">Featured equipment</h2></div>
        <div className="listing-grid">{featured.items.map((item) => <ListingCard key={item.id} item={item} signedIn={Boolean(session)} />)}</div>
      </section>}
      <section className="home-section" id="how-it-works" aria-labelledby="how-heading">
        <div className="section-heading"><div><h2 id="how-heading">How renting works</h2><p>Find it, request it and arrange a local pickup.</p></div></div>
        <SpotlightCard style={{ "--spotlight-card-surface": "var(--card)", "--spotlight-card-border": "var(--border)", "--spotlight-card-shadow": "var(--shadow)", padding: "1.3rem" } as React.CSSProperties} spotlightColor="#a78bfa" intensity={0.11} flare={false}>
        <div className="steps-grid">
          <div><Search aria-hidden="true" /><h3>Find nearby gear</h3><p>Search by item and narrow the results to your area.</p></div>
          <div><CalendarCheck aria-hidden="true" /><h3>Request your dates</h3><p>Check the daily rate and send a request to the owner.</p></div>
          <div><PackageCheck aria-hidden="true" /><h3>Pick up and return</h3><p>Agree on pickup with the owner and return it on time.</p></div>
        </div>
        </SpotlightCard>
      </section>
      <section className="mobility home-section" aria-label="Rent!t Mobility">
        <div className="mobility-glass" aria-hidden="true"><GlassSurface renderer="svg" refraction={false} width={220} height={160} borderRadius={28} blur={6} backgroundOpacity={0.1} /></div>
        <div className="mobility-icon"><CarFront size={35} aria-hidden="true" /></div>
        <div><h2>Rent!t Mobility</h2><p>Cars and motorcycles are coming soon.</p></div>
      </section>
    </main>
  )
}

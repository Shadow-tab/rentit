import { notFound } from "next/navigation"
import { getSession } from "@/lib/auth/access"
import { getStorefront } from "@/lib/marketplace/catalog"
import { ListingCard } from "@/components/marketplace/listing-card"

export default async function Storefront({ params }: PageProps<"/business/[slug]">) {
  const { slug } = await params
  if (!/^[a-z0-9-]{1,100}$/.test(slug)) notFound()
  const session = await getSession()
  const shop = await getStorefront(slug, session?.user.id)
  if (!shop) notFound()
  const { profile, items } = shop
  return <main className="shell inner-page">
    <header className="panel page-heading">
      <p>{profile.category}{profile.city && ` · ${profile.neighborhood}, ${profile.city}`}</p>
      <h1>{profile.name}</h1><p className="item-description">{profile.description}</p>
    </header>
    <section aria-label="Available equipment">
      {items.length ? <div className="listing-grid">{items.map((item) => <ListingCard key={item.id} item={item} signedIn={Boolean(session)} />)}</div>
        : <div className="empty-panel"><h2>No published equipment yet</h2></div>}
    </section>
  </main>
}

import { MapPin } from "lucide-react"
import Link from "next/link"
import type { PublicListing } from "@/lib/marketplace/catalog"
import { rupees } from "@/lib/marketplace/presentation"
import { ProductPhoto } from "./product-photo"
import { FavoriteButton } from "./favorite-button"

export function ListingCard({ item, signedIn }: { item: PublicListing; signedIn: boolean }) {
  const href = `/listings/${item.id}`
  return (
    <article className="listing-card">
      <div className="listing-image">
        <Link className="listing-photo-link" href={href} tabIndex={-1} aria-hidden="true"><ProductPhoto url={item.cover} alt="" sizes="(max-width: 560px) 90vw, (max-width: 1000px) 46vw, 300px" /></Link>
        <FavoriteButton id={item.id} initialSaved={item.saved} signedIn={signedIn} name={item.title} />
      </div>
      <div className="listing-copy">
        <div className="listing-meta"><span>{item.category}</span>{item.demonstration && <span>Demo</span>}</div>
        <h3><Link href={href}>{item.title}</Link></h3>
        <p className="listing-location"><MapPin size={15} aria-hidden="true" /> {item.neighborhood}, {item.city}</p>
        <p className="listing-price"><strong>{rupees(item.dailyRateMinor)}</strong> <span>/ day</span></p>
      </div>
    </article>
  )
}

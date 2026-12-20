import { PrivateNoteForm } from "@/components/marketplace/private-note-form"
import { ArrowLeft, CalendarDays, MapPin, ShieldCheck, UserRound } from "lucide-react"
import Link from "next/link"
import { notFound } from "next/navigation"
import { z } from "zod"
import { getSession } from "@/lib/auth/access"
import { getPublicListing } from "@/lib/marketplace/catalog"
import { rupees, todayInKarachi } from "@/lib/marketplace/presentation"
import { Gallery } from "@/components/marketplace/gallery"
import { FavoriteButton } from "@/components/marketplace/favorite-button"
import { BookingForm } from "@/components/marketplace/booking-form"

export default async function ListingPage({ params, searchParams }: PageProps<"/listings/[id]">) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const [session, query] = await Promise.all([getSession(), searchParams])
  const item = await getPublicListing(id, session?.user.id, query.preview === "1")
  if (!item) notFound()
  const today = todayInKarachi()
  const isBookable = item.bookingEnabled && !item.demonstration && !item.owner.owned && item.depositMinor > 0

  return (
    <main className="shell inner-page">
      <Link href="/explore" className="text-action back-link"><ArrowLeft size={17} aria-hidden="true" /> Explore rentals</Link>
      {query.published === "1" && item.owner.owned && <p className="success-banner" role="status">Your item is published.</p>}
      {!item.published && <p className="success-banner" role="status">Owner preview · this listing is hidden from the marketplace.</p>}
      <div className="detail-layout">
        <div className="detail-main">
          <header className="page-heading">
            <p className="detail-category">{item.category}{item.demonstration ? " · Demo listing" : ""}</p>
            <h1>{item.title}</h1>
            <p className="listing-location"><MapPin size={18} aria-hidden="true" /> {item.neighborhood}, {item.city}</p>
            {isBookable && <a href="#rental-checkout" className="action action-outline mt-3 md:hidden">Choose rental dates</a>}
          </header>
          <div className="gallery-wrapper"><Gallery title={item.title} photos={item.photos} />{item.published && <FavoriteButton id={item.id} initialSaved={item.saved} signedIn={Boolean(session)} name={item.title} />}</div>
          {!item.demonstration && item.photos.some(({ url }) => url.startsWith("https://rentit-demo.invalid/equipment/")) && <p className="muted-copy">This gallery includes demonstration photography.</p>}
          <section className="panel detail-about"><h2>About this item</h2><p className="item-description">{item.description}</p><dl><dt>Condition</dt><dd>{item.condition ?? "Ask the owner"}</dd><dt>Pickup or delivery</dt><dd>{item.fulfillment === "BOTH" ? "Pickup or delivery" : item.fulfillment === "DELIVERY" ? "Delivery by arrangement" : "Pickup"}</dd></dl>{item.accessories && <p className="item-description">Included: {item.accessories}</p>}</section>
          <section className="panel owner-card"><UserRound aria-hidden="true" /><div><h2>{item.demonstration ? "Demonstration inventory" : item.owner.slug ? <Link className="text-action" href={`/business/${item.owner.slug}`}>{item.owner.display}</Link> : item.owner.display}</h2>
            <p>{item.demonstration ? "Illustrative equipment and imagery for exploring Rent!t." : item.owner.business ? "Business owner" : "Individual owner"} · {item.city}</p></div></section>
        </div>
        <aside className="detail-aside" aria-label="Rental information">
          <section className="panel booking-panel" id="rental-checkout">
            <h2>{rupees(item.dailyRateMinor)} <span>/ day</span></h2>
            <p className="muted-copy">Security deposit · {rupees(item.depositMinor)}</p>
            {isBookable && session ? <BookingForm id={item.id} today={today} blocked={item.blocked} />
              : isBookable ? <Link className="action action-primary" href={`/sign-in?next=/listings/${item.id}`}>Sign in to request rental</Link>
              : <p className="availability-message">{item.demonstration ? "Demo item · unavailable to book" : item.owner.owned ? "This is your listing." : !item.bookingEnabled ? "This category is coming soon." : "The owner needs to set a refundable deposit."}</p>}
          </section>
          {!item.demonstration && item.bookingEnabled && <section className="panel policy-panel">
            <h2><CalendarDays size={19} aria-hidden="true" /> Availability</h2>
            {item.blocked.length ? <><p>Reserved dates (return date excluded)</p><ul>{item.blocked.map(({ start, end }) => <li key={`${start}/${end}`}>{start} → {end}</li>)}</ul></>
              : <p>No upcoming reservations shown. The owner confirms your request.</p>}
          </section>}
          <section className="panel policy-panel">
            <h2><ShieldCheck size={20} aria-hidden="true" /> Rental policies</h2>
            {item.rentalRules && <p className="item-description">{item.rentalRules}</p>}<ul><li>Agree on pickup and return with the owner.</li><li>Return the item in the condition received.</li><li>Arrange any deposit directly. Rent!t doesn’t collect payments.</li></ul>
          </section>
          {item.published && session && !item.owner.owned && <details className="panel owner-controls">
            <summary>Report this listing</summary>
            <PrivateNoteForm path={`/api/listings/${item.id}/report`} field="reason" label="Reason for reporting" button="Send listing report" maxLength={1000} />
          </details>}
        </aside>
      </div>
    </main>
  )
}

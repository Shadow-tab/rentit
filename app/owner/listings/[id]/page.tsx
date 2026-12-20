import { notFound, redirect } from "next/navigation"
import { getSession } from "@/lib/auth/access"
import { ListingForm } from "@/components/marketplace/listing-form"
import { ListingManagement } from "@/components/marketplace/listing-management"
import { getCatalogOptions } from "@/lib/marketplace/catalog"
import { isListingStorageConfigured } from "@/lib/marketplace/listing-storage"
import { ownerDashboard, ownerEditor } from "@/lib/marketplace/owner"
import type { DraftFields } from "@/lib/marketplace/owner-input"
import { todayInKarachi } from "@/lib/marketplace/presentation"

export default async function EditListing({ params, searchParams }: PageProps<"/owner/listings/[id]">) {
  if (!await getSession()) redirect("/sign-in?next=/owner")
  const { id } = await params
  const [editor, options, { companies }, query] = await Promise.all([ownerEditor(id), getCatalogOptions(), ownerDashboard(), searchParams])
  if (!editor) notFound()
  const uploads = isListingStorageConfigured()
  const companyOptions = companies.map(({ id, name }) => ({ id, name }))
  if (editor.kind === "draft") return <main className="shell inner-page narrow-page">
    <header className="page-heading"><h1>Edit draft</h1></header>
    <ListingForm {...options} companies={companyOptions} record={{ id, kind: "draft" }} initial={editor.data} uploads={uploads} />
  </main>

  const { listing, cityId, images } = editor
  const state = listing.state ?? (listing.published ? "PUBLISHED" : "PAUSED")
  const initial: DraftFields = {
    title: listing.title, description: listing.description, condition: listing.condition as DraftFields["condition"] ?? undefined,
    publicOwnerName: listing.publicOwnerName ?? "", categoryId: listing.categoryId, cityId, neighborhoodId: listing.neighborhoodId,
    businessId: listing.businessId ?? undefined, dailyRateMinor: listing.dailyRateMinor, depositMinor: listing.depositMinor || undefined,
    accessories: listing.accessories, fulfillment: listing.fulfillment as DraftFields["fulfillment"], rentalRules: listing.rentalRules,
    demoPhotos: images.flatMap(({ url }) => {
      const match = /^https:\/\/rentit-demo\.invalid\/equipment\/([a-z]+)\.webp$/.exec(url)
      return match ? [match[1] as NonNullable<DraftFields["demoPhotos"]>[number]] : []
    }),
  }
  return <main className="shell inner-page">
    <header className="page-heading"><h1>{listing.title}</h1></header>
    {listing.moderatedAt && <p className="availability-message mb-4">This listing is hidden by moderation. Existing rentals remain available.</p>}
    {query.saved === "1" && <p className="success-banner" role="status">Listing saved.</p>}
    <div className="owner-dashboard-grid">
      {state !== "ARCHIVED" && <section aria-label="Edit listing"><ListingForm key={listing.updatedAt.toISOString()} {...options} companies={companyOptions}
        record={{ id, kind: "listing" }} initial={initial} uploads={uploads} /></section>}
      <ListingManagement id={id} state={state} blocks={editor.blocks} reservations={editor.reservations} images={images}
        uploads={uploads} today={todayInKarachi()} />
    </div>
  </main>
}

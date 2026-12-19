import { redirect } from "next/navigation"
import { getSession } from "@/lib/auth/access"
import { getCatalogOptions } from "@/lib/marketplace/catalog"
import { isListingStorageConfigured } from "@/lib/marketplace/listing-storage"
import { ownerDashboard } from "@/lib/marketplace/owner"
import { ListingForm } from "@/components/marketplace/listing-form"

export const metadata = { title: "List an item" }

export default async function ListPage() {
  if (!await getSession()) redirect("/sign-in?next=/list")
  const [options, { companies }] = await Promise.all([getCatalogOptions(), ownerDashboard()])
  return <main className="shell inner-page narrow-page">
    <header className="page-heading"><h1>List an item</h1><p>Create an equipment listing for your neighborhood.</p></header>
    <ListingForm {...options} companies={companies.map(({ id, name }) => ({ id, name }))} uploads={isListingStorageConfigured()} />
  </main>
}

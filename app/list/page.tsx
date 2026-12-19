import { redirect } from "next/navigation"
import { getSession } from "@/lib/auth/access"
import { getCatalogOptions } from "@/lib/marketplace/catalog"
import { ListingForm } from "@/components/marketplace/listing-form"

export const metadata = { title: "List an item" }

export default async function ListPage() {
  const session = await getSession()
  if (!session) redirect("/sign-in?next=/list")
  const options = await getCatalogOptions()
  return <main className="shell inner-page narrow-page">
    <header className="page-heading"><h1>List an item</h1><p>Share equipment with your neighborhood. Only the area you select is published.</p></header>
    <ListingForm {...options} />
  </main>
}

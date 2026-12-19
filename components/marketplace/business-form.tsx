"use client"
import { useRouter } from "next/navigation"
import { useState, type FormEvent } from "react"
import type { CatalogOptions } from "@/lib/marketplace/catalog"
import { businessCategories } from "@/lib/marketplace/owner-input"
import { OwnerLocation } from "./owner-location"
import { ownerPost } from "./owner-request"

export function BusinessForm({ places, company }: {
  places: CatalogOptions["places"]
  company?: { id: string; name: string; description: string; category: string; neighborhoodId: string | null }
}) {
  const router = useRouter()
  const [area, setArea] = useState<string | undefined>(company?.neighborhoodId ?? undefined)
  const [city, setCity] = useState(places.find(({ id }) => id === company?.neighborhoodId)?.cityId)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState("")
  const [failed, setFailed] = useState(false)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    setPending(true)
    setMessage("")
    try {
      await ownerPost(`/api/owner/business${company ? `/${company.id}` : ""}`, { ...Object.fromEntries(data), cityId: city, neighborhoodId: area })
      if (!company) { form.reset(); setCity(undefined); setArea(undefined) }
      setFailed(false)
      setMessage("Business profile saved.")
      router.refresh()
    } catch (error) {
      setFailed(true)
      setMessage(error instanceof Error ? error.message : "Couldn’t save the business profile.")
    } finally { setPending(false) }
  }

  return <form className="listing-form" onSubmit={save}>
    <label className="field"><span>Business name</span><input name="name" required minLength={2} maxLength={80} defaultValue={company?.name} /></label>
    <div className="field"><label htmlFor={`business-category-${company?.id ?? "new"}`}>Business category</label>
      <select name="category" id={`business-category-${company?.id ?? "new"}`} defaultValue={company?.category}>{businessCategories.map((name) => <option key={name}>{name}</option>)}</select>
    </div>
    <label className="field"><span>Business description</span><textarea name="description" required minLength={10} maxLength={1000} rows={3} defaultValue={company?.description} /></label>
    <OwnerLocation places={places} cityId={city} neighborhoodId={area} onChange={(cityId, areaId) => { setCity(cityId); setArea(areaId) }} />
    <button className="action action-primary" disabled={pending}>{pending ? "Saving…" : "Save business profile"}</button>
    {message && <p className={failed ? "form-error" : "muted-copy"} role={failed ? "alert" : "status"}>{message}</p>}
  </form>
}

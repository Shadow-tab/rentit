"use client"

import { useRouter } from "next/navigation"
import { useState, type FormEvent } from "react"
import type { CatalogOptions } from "@/lib/marketplace/catalog"

export function ListingForm({ groups, places }: CatalogOptions) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const value = (key: string) => String(form.get(key) ?? "").trim()
    setPending(true)
    setError("")
    try {
      const response = await fetch("/api/listings", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: value("title"), description: value("description"), publicOwnerName: value("owner"),
          condition: value("condition"), categoryId: value("category"), neighborhoodId: value("area"),
          dailyRateMinor: Math.round(Number(value("price")) * 100),
          depositMinor: Math.round(Number(value("deposit")) * 100),
          photo: value("photo") || undefined,
        }),
      })
      const data = await response.json()
      if (!response.ok) { setError(data.error); return }
      router.push(`/listings/${data.id}?published=1`)
    } catch {
      setError("Couldn’t publish the listing. Try again.")
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={publish} className="panel listing-form">
      <label className="field"><span>Item name</span><input name="title" required minLength={3} maxLength={160} placeholder="Cordless drill kit" /></label>
      <div className="form-row">
        <div className="field"><label htmlFor="listing-category">Category</label><select id="listing-category" name="category" required defaultValue=""><option value="" disabled>Choose a category</option>{groups.filter((group) => group.enabled).map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}</select></div>
        <div className="field"><label htmlFor="listing-condition">Condition</label><select id="listing-condition" name="condition" required defaultValue=""><option value="" disabled>Select condition</option><option>Like new</option><option>Good</option><option>Fair</option></select></div>
      </div>
      <label className="field"><span>Description</span><textarea name="description" rows={4} minLength={10} maxLength={2000} required placeholder="Describe the item and what’s included. Keep contact details and exact addresses private." /></label>
      <div className="form-row">
        <div className="field"><label htmlFor="listing-area">Neighborhood</label><select id="listing-area" name="area" required defaultValue=""><option value="" disabled>Select an area</option>{places.map((place) => <option key={place.id} value={place.id}>{place.name}, {place.city}</option>)}</select></div>
        <label className="field"><span>Public display name</span><input name="owner" required maxLength={80} placeholder="e.g. Ayesha’s Equipment" /></label>
      </div>
      <div className="form-row">
        <label className="field"><span>Daily rate (PKR)</span><input name="price" type="number" step=".01" min=".01" max="21474836.47" required /></label>
        <label className="field"><span>Security deposit (PKR)</span><input name="deposit" type="number" step=".01" min="0" max="21474836.47" defaultValue="0" required /></label>
      </div>
      <label className="field"><span>Public HTTPS photo URL (optional)</span><input name="photo" type="url" maxLength={600} placeholder="https://…" /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="action action-primary" disabled={pending}>{pending ? "Publishing…" : "Publish listing"}</button>
    </form>
  )
}

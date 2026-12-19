"use client"

import { useId } from "react"
import type { CatalogOptions } from "@/lib/marketplace/catalog"

export function OwnerLocation({ places, cityId, neighborhoodId, onChange }: {
  places: CatalogOptions["places"]; cityId?: string; neighborhoodId?: string
  onChange: (cityId: string | undefined, neighborhoodId: string | undefined) => void
}) {
  const label = useId()
  const cities = Array.from(new Map(places.map((place) => [place.cityId, place.city])))
  return <div className="form-row">
    <div className="field"><label htmlFor={`${label}-city`}>City</label>
      <select id={`${label}-city`} required value={cityId ?? ""} onChange={(event) => onChange(event.target.value || undefined, undefined)}>
        <option value="">Choose a city</option>
        {cities.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </div>
    <div className="field"><label htmlFor={`${label}-area`}>Neighborhood</label>
      <select id={`${label}-area`} required disabled={!cityId} value={neighborhoodId ?? ""}
        onChange={(event) => onChange(cityId, event.target.value || undefined)}>
        <option value="">Choose a neighborhood</option>
        {places.filter((place) => place.cityId === cityId).map((place) => <option key={place.id} value={place.id}>{place.name}</option>)}
      </select>
    </div>
  </div>
}

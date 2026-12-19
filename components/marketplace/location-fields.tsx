"use client"

import { useId, useState } from "react"
import type { CatalogOptions } from "@/lib/marketplace/catalog"

type Props = {
  places: CatalogOptions["places"]
  initialCity?: string
  initialArea?: string
  compact?: boolean
}

export function LocationFields({ places, initialCity = "", initialArea = "", compact }: Props) {
  const id = useId()
  const [city, setCity] = useState(initialCity || (initialArea ? places.find((place) => place.slug === initialArea)?.citySlug ?? "" : ""))
  const [area, setArea] = useState(initialArea)
  const cities = Array.from(new Map(places.map((place) => [place.citySlug, place.city])))
  return (
    <>
      <div className={compact ? "search-field" : "field"}>
        <label htmlFor={`city-${id}`}>City</label>
        <select id={`city-${id}`} name="city" value={city} onChange={(event) => { setCity(event.target.value); setArea("") }}>
          <option value="">All cities</option>
          {cities.map(([slug, name]) => <option key={slug} value={slug}>{name}</option>)}
        </select>
      </div>
      <div className={compact ? "search-field" : "field"}>
        <label htmlFor={`area-${id}`}>Neighborhood</label>
        <select id={`area-${id}`} name="area" value={area} onChange={(event) => setArea(event.target.value)} disabled={!city}>
          <option value="">{compact ? "All areas" : "All neighborhoods"}</option>
          {places.filter((place) => place.citySlug === city).map((place) => <option key={place.id} value={place.slug}>{place.name}</option>)}
        </select>
      </div>
    </>
  )
}

import type { NeonDatabase } from "drizzle-orm/neon-serverless"
import { categories, cities, neighborhoods } from "../lib/db/schema"

const initialCategories = [
  ["photography-videography", "Photography and videography"],
  ["generators-power", "Generators and power"],
  ["tools-machinery", "Tools and machinery"],
  ["events", "Events"],
  ["catering-equipment", "Catering equipment"],
  ["electronics", "Electronics"],
  ["home-appliances", "Home appliances"],
  ["furniture", "Furniture"],
  ["sports-outdoors", "Sports and outdoors"],
  ["motorcycles", "Motorcycles", false],
  ["cars", "Cars", false],
] as const

const places = [
  { slug: "islamabad", name: "Islamabad", neighborhoods: [
    ["f-7", "F-7"], ["f-10", "F-10"], ["g-9", "G-9"], ["i-8", "I-8"],
  ] },
  { slug: "rawalpindi", name: "Rawalpindi", neighborhoods: [
    ["saddar", "Saddar"], ["satellite-town", "Satellite Town"], ["chaklala", "Chaklala"],
  ] },
]

export async function seedCatalog(tx: Pick<NeonDatabase, "insert" | "select">) {
  const categoryRows = await tx.insert(categories).values(initialCategories.map(([slug, name, enabled]) => ({
    slug, name, bookingEnabled: enabled ?? true,
  }))).onConflictDoNothing({ target: categories.slug }).returning({ id: categories.id })
  await tx.insert(cities).values(places.map(({ slug, name }) => ({ slug, name })))
    .onConflictDoNothing({ target: cities.slug })
  const cityRows = await tx.select().from(cities)
  const cityIds = new Map(cityRows.map(({ id, slug }) => [slug, id]))
  const neighborhoodRows = await tx.insert(neighborhoods).values(places.flatMap((place) => {
    const cityId = cityIds.get(place.slug)
    if (!cityId) throw new Error("Seed city missing.")
    return place.neighborhoods.map(([slug, name]) => ({ cityId, slug, name }))
  })).onConflictDoNothing({ target: [neighborhoods.cityId, neighborhoods.slug] }).returning({ id: neighborhoods.id })
  return { categoryRows, neighborhoodRows }
}

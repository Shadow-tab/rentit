import { categories, cities, listings, neighborhoods, user } from "../lib/db/schema"
import { eq } from "drizzle-orm"
import { openDevelopmentDatabase } from "./database"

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

async function main() {
  const { db, pool } = openDevelopmentDatabase()
  try {
    await db.transaction(async (tx) => {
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
      const [category] = await tx.select({ id: categories.id }).from(categories)
        .where(eq(categories.slug, "photography-videography"))
      const [location] = await tx.select({ id: neighborhoods.id }).from(neighborhoods)
        .where(eq(neighborhoods.slug, "f-7"))
      if (!category || !location) throw new Error("Demonstration catalog data missing.")

      const ownerId = "rentit-synthetic-demo"
      await tx.insert(user).values({
        id: ownerId, name: "Rent!t demonstration fixture", email: "rentit-demo@example.invalid",
      }).onConflictDoNothing({ target: user.id })
      await tx.insert(listings).values({
        id: "51ea4819-fc93-4d79-b33d-02e2ffab21d9", ownerId,
        categoryId: category.id, neighborhoodId: location.id,
        title: "Demo camera kit",
        description: "Synthetic catalog fixture for development.",
        dailyRateMinor: 250000, depositMinor: 1000000, published: false,
      }).onConflictDoNothing({ target: listings.id })
      console.log(`Seed added ${categoryRows.length} categories and ${neighborhoodRows.length} neighborhoods.`)
    })
  } finally {
    await pool.end()
  }
}

main().catch(() => {
  console.error("Development seed failed.")
  process.exitCode = 1
})

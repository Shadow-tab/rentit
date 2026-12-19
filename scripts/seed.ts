import { categories, cities, listingImages, listings, neighborhoods, user } from "../lib/db/schema"
import { and, eq } from "drizzle-orm"
import { demoInventory } from "./demo-inventory"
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
      const ownerId = "rentit-synthetic-demo"
      await tx.insert(user).values({
        id: ownerId, name: "Rent!t demonstration fixture", email: "rentit-demo@example.invalid",
      }).onConflictDoNothing({ target: user.id })

      const allCategories = await tx.select({ id: categories.id, slug: categories.slug }).from(categories)
      const allAreas = await tx.select({ id: neighborhoods.id, slug: neighborhoods.slug, city: cities.slug })
        .from(neighborhoods).innerJoin(cities, eq(neighborhoods.cityId, cities.id))
      let demosAdded = 0
      for (const [index, [image, group, city, area, title, description, price]] of demoInventory.entries()) {
        const category = allCategories.find(({ slug }) => slug === group)
        const location = allAreas.find((record) => record.city === city && record.slug === area)
        if (!category || !location) throw new Error("Demonstration catalog data missing.")
        const id = `51ea4819-fc93-4d79-b33d-02e2ffab22${String(index + 1).padStart(2, "0")}`
        const [created] = await tx.insert(listings).values({
          id, ownerId, categoryId: category.id, neighborhoodId: location.id, title, description,
          condition: "Good", publicOwnerName: "Rent!t demonstration", demonstration: true,
          dailyRateMinor: price * 100, depositMinor: price * 300, published: true,
          createdAt: new Date(Date.UTC(2026, 0, 1, 0, index)),
        }).onConflictDoNothing({ target: listings.id }).returning({ id: listings.id })
        if (created) demosAdded++
        const [fixture] = await tx.select({ id: listings.id }).from(listings).where(and(
          eq(listings.id, id), eq(listings.ownerId, ownerId), eq(listings.demonstration, true),
        ))
        if (!fixture) throw new Error("Demonstration ID conflicts with another listing.")
        await tx.insert(listingImages).values({
          listingId: id, url: `https://rentit-demo.invalid/equipment/${image}.webp`, alt: title,
        }).onConflictDoNothing({ target: [listingImages.listingId, listingImages.position] })
      }
      console.log(`Seed added ${demosAdded} published demonstration listings.`)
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

import "server-only"

import { asc, eq } from "drizzle-orm"
import { db } from "@/lib/db"
import { categories, cities, listings, neighborhoods } from "@/lib/db/schema"

export function listPublicListings() {
  return db.select({
    id: listings.id,
    title: listings.title,
    description: listings.description,
    dailyRateMinor: listings.dailyRateMinor,
    depositMinor: listings.depositMinor,
    currency: listings.currency,
    city: cities.name,
    neighborhood: neighborhoods.name,
    category: categories.name,
    bookingEnabled: categories.bookingEnabled,
  }).from(listings)
    .innerJoin(categories, eq(categories.id, listings.categoryId))
    .innerJoin(neighborhoods, eq(neighborhoods.id, listings.neighborhoodId))
    .innerJoin(cities, eq(cities.id, neighborhoods.cityId))
    .where(eq(listings.published, true)).orderBy(asc(listings.title)).limit(100)
}

import "server-only"

import { and, eq } from "drizzle-orm"
import { z } from "zod"
import { requireUser } from "@/lib/auth/access"
import { db } from "@/lib/db"
import { categories, favorites, listingImages, listings, neighborhoods } from "@/lib/db/schema"

const minorUnits = z.number().int().min(0).max(2147483647)
const photo = z.url({ protocol: /^https$/ }).max(600).refine((value) => {
  const url = URL.parse(value)
  return Boolean(url && !url.username && !url.password && !url.port &&
    /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname) && !/\.(invalid|local|localhost|internal)$/i.test(url.hostname))
})
const listingInput = z.strictObject({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(10).max(2000),
  publicOwnerName: z.string().trim().min(1).max(80),
  condition: z.enum(["Like new", "Good", "Fair"]),
  categoryId: z.uuid(),
  neighborhoodId: z.uuid(),
  dailyRateMinor: minorUnits.min(1),
  depositMinor: minorUnits,
  photo: photo.optional(),
})

export class ListingUnavailable extends Error {}

export async function publishListing(input: unknown) {
  const user = await requireUser()
  const { photo, ...listing } = listingInput.parse(input)

  return db.transaction(async (tx) => {
    const [category] = await tx.select({ enabled: categories.bookingEnabled }).from(categories)
      .where(eq(categories.id, listing.categoryId)).for("share")
    const [location] = await tx.select({ id: neighborhoods.id }).from(neighborhoods)
      .where(eq(neighborhoods.id, listing.neighborhoodId)).for("key share")
    if (!category?.enabled || !location) throw new ListingUnavailable()
    const [created] = await tx.insert(listings).values({
      ...listing, ownerId: user.id, published: true,
    }).returning({ id: listings.id })
    if (photo) await tx.insert(listingImages).values({ listingId: created.id, url: photo, alt: listing.title })
    return created
  })
}

export async function setFavorite(id: string, save: boolean) {
  const user = await requireUser()
  const listingId = z.uuid().parse(id)
  if (save) {
    await db.transaction(async (tx) => {
      const [item] = await tx.select({ id: listings.id }).from(listings)
        .where(and(eq(listings.id, listingId), eq(listings.published, true))).for("share")
      if (!item) throw new ListingUnavailable()
      await tx.insert(favorites).values({ userId: user.id, listingId }).onConflictDoNothing()
    })
  } else {
    await db.delete(favorites).where(and(eq(favorites.userId, user.id), eq(favorites.listingId, listingId)))
  }
}

import "server-only"

import { and, eq, isNull } from "drizzle-orm"
import { z } from "zod"
import { requireUser } from "@/lib/auth/access"
import { assertMarketplaceEnabled, publiclyUnrestricted } from "./restrictions"
import { db } from "@/lib/db"
import { favorites, listingReports, listings } from "@/lib/db/schema"

export class ListingUnavailable extends Error {}

export async function setFavorite(id: string, save: boolean) {
  const user = await requireUser()
  const listingId = z.uuid().parse(id)
  if (save) {
    await db.transaction(async (tx) => {
      await assertMarketplaceEnabled(user.id, tx)
      const [item] = await tx.select({ id: listings.id }).from(listings)
        .where(and(eq(listings.id, listingId), eq(listings.published, true), isNull(listings.moderatedAt), publiclyUnrestricted())).for("share")
      if (!item) throw new ListingUnavailable()
      await tx.insert(favorites).values({ userId: user.id, listingId }).onConflictDoNothing()
    })
  } else {
    await db.delete(favorites).where(and(eq(favorites.userId, user.id), eq(favorites.listingId, listingId)))
  }
}

export async function reportListing(id: string, input: unknown) {
  const user = await requireUser()
  const listingId = z.uuid().parse(id)
  const { reason } = z.strictObject({ reason: z.string().trim().min(5).max(1000) }).parse(input)
  return db.transaction(async (tx) => {
    const [item] = await tx.select({ owner: listings.ownerId }).from(listings).where(and(eq(listings.id, listingId),
      eq(listings.published, true), isNull(listings.moderatedAt), publiclyUnrestricted())).for("share")
    if (!item || item.owner === user.id) throw new ListingUnavailable()
    await tx.insert(listingReports).values({ listingId, reporterId: user.id, reason }).onConflictDoNothing()
    return { recorded: true }
  })
}

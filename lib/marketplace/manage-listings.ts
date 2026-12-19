import "server-only"

import { and, eq } from "drizzle-orm"
import { z } from "zod"
import { requireUser } from "@/lib/auth/access"
import { db } from "@/lib/db"
import { favorites, listings } from "@/lib/db/schema"

export class ListingUnavailable extends Error {}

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

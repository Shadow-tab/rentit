import "server-only"
import { and, eq, isNotNull, notExists } from "drizzle-orm"
import { AccessError, requireUser } from "@/lib/auth/access"
import { db } from "@/lib/db"
import { listings, profiles } from "@/lib/db/schema"

type Reader = Pick<typeof db, "select">

export const publiclyUnrestricted = () => notExists(db.select({ id: profiles.userId }).from(profiles)
  .where(and(eq(profiles.userId, listings.ownerId), isNotNull(profiles.restrictedAt))))

export async function assertMarketplaceEnabled(userId: string, reader: Reader = db) {
  const [profile] = await reader.select({ restriction: profiles.restrictedAt }).from(profiles)
    .where(eq(profiles.userId, userId)).for("share")
  if (profile?.restriction) throw new AccessError(403, "This account is restricted from starting new marketplace activity.")
}

export async function requireMarketplaceUser() {
  const user = await requireUser()
  await assertMarketplaceEnabled(user.id)
  return user
}

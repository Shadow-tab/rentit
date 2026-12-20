import "server-only"

import { and, desc, eq, gt, sql } from "drizzle-orm"
import { z } from "zod"
import { requireUser } from "@/lib/auth/access"
import { db } from "@/lib/db"
import { auditLogs, bookings, businesses, categories, listingBlocks, listingDrafts, listingImages, listings, neighborhoods } from "@/lib/db/schema"
import { businessFields, draftFields, listingFields, type DraftFields } from "./owner-input"
import { assertMarketplaceEnabled, requireMarketplaceUser } from "./restrictions"
import { todayInKarachi } from "./presentation"

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
export class OwnerError extends Error {
  constructor(readonly status: 400 | 404 | 409 | 503, message: string) { super(message) }
}
const unavailable = () => new OwnerError(404, "Listing unavailable.")
const bookingStatuses = sql`('ACCEPTED', 'DEPOSIT_RECORDED', 'PICKED_UP', 'RETURNED', 'DISPUTED')`
const mine = (id: string, ownerId: string) => and(eq(listings.id, id), eq(listings.ownerId, ownerId))

async function ownedListing(tx: Tx, id: string, ownerId: string) {
  const [row] = await tx.select().from(listings).where(mine(id, ownerId)).for("update")
  if (!row) throw unavailable()
  return row
}

async function validateLocation(tx: Tx, cityId: string, neighborhoodId: string) {
  const [place] = await tx.select({ id: neighborhoods.id }).from(neighborhoods)
    .where(and(eq(neighborhoods.id, neighborhoodId), eq(neighborhoods.cityId, cityId))).for("share")
  if (!place) throw new OwnerError(400, "Choose a neighborhood in the selected city.")
}

async function validateCategory(tx: Tx, id: string) {
  const [category] = await tx.select({ enabled: categories.bookingEnabled }).from(categories).where(eq(categories.id, id)).for("share")
  if (!category?.enabled) throw new OwnerError(400, "Choose a category currently open for equipment rentals.")
}

async function audit(tx: Tx, actorId: string, entityId: string, action: string) {
  await tx.insert(auditLogs).values({ actorId, entityId, action })
}

export async function saveDraft(input: unknown, draftId?: string) {
  const { id: ownerId } = await requireUser()
  const data = draftFields.parse(input)

  return db.transaction(async (tx) => {
    await assertMarketplaceEnabled(ownerId, tx)
    if (data.cityId && data.neighborhoodId) await validateLocation(tx, data.cityId, data.neighborhoodId)
    if (data.categoryId) await validateCategory(tx, data.categoryId)
    if (data.businessId) {
      const [business] = await tx.select({ id: businesses.id }).from(businesses)
        .where(and(eq(businesses.id, data.businessId), eq(businesses.ownerId, ownerId)))
      if (!business) throw new OwnerError(400, "Choose a business that belongs to your account.")
    }
    const [draft] = draftId
      ? await tx.update(listingDrafts).set({ data, updatedAt: new Date() })
        .where(and(eq(listingDrafts.id, z.uuid().parse(draftId)), eq(listingDrafts.ownerId, ownerId))).returning({ id: listingDrafts.id })
      : await tx.insert(listingDrafts).values({ data, ownerId }).returning({ id: listingDrafts.id })
    if (!draft) throw unavailable()
    await audit(tx, ownerId, draft.id, "LISTING_DRAFT_SAVED")
    return draft
  })
}

export async function saveListing(input: unknown, target?: { id: string; draft: boolean }) {
  const { id: ownerId } = await requireUser()
  const { cityId, demoPhotos, blockedFrom, blockedUntil, ...values } = listingFields.parse(input)
  const id = target && z.uuid().parse(target.id)

  return db.transaction(async (tx) => {
    await assertMarketplaceEnabled(ownerId, tx)
    const current = id && !target?.draft ? await ownedListing(tx, id, ownerId) : null
    if (current?.state === "ARCHIVED") throw new OwnerError(409, "Archived listings can’t be edited.")
    if (id && target?.draft) {
      const [draft] = await tx.select({ id: listingDrafts.id }).from(listingDrafts)
        .where(and(eq(listingDrafts.id, id), eq(listingDrafts.ownerId, ownerId))).for("update")
      if (!draft) throw unavailable()
    }
    await validateLocation(tx, cityId, values.neighborhoodId)
    await validateCategory(tx, values.categoryId)
    if (values.businessId) {
      const [business] = await tx.select({ id: businesses.id }).from(businesses)
        .where(and(eq(businesses.id, values.businessId), eq(businesses.ownerId, ownerId))).for("share")
      if (!business) throw new OwnerError(400, "Choose a business that belongs to your account.")
    }

    if (current && (blockedFrom || blockedUntil)) throw new OwnerError(400, "Use Manage listing to change blocked dates.")
    if (blockedFrom && blockedFrom < todayInKarachi()) throw new OwnerError(400, "The first unavailable date must be today or later.")
    const fields = { ...values, businessId: values.businessId ?? null, updatedAt: new Date() }
    const [listing] = current
      ? await tx.update(listings).set(fields).where(mine(current.id, ownerId)).returning({ id: listings.id })
      : await tx.insert(listings).values({ ...fields, id, ownerId, state: "PUBLISHED", published: true }).returning({ id: listings.id })

    if (blockedFrom && blockedUntil) {
      await tx.insert(listingBlocks).values({ listingId: listing.id, startDate: blockedFrom, endDate: blockedUntil })
    }
    if (demoPhotos !== undefined) {
      await tx.delete(listingImages).where(and(eq(listingImages.listingId, listing.id),
        sql`${listingImages.url} LIKE 'https://rentit-demo.invalid/equipment/%'`))
      const [last] = await tx.select({ position: sql<number>`coalesce(max(${listingImages.position}), -1)::int` })
        .from(listingImages).where(eq(listingImages.listingId, listing.id))
      if (last.position + demoPhotos.length >= 2147483647) throw new OwnerError(409, "Remove unused photos before adding more.")
      const [photoCount] = await tx.select({ count: sql<number>`count(*)::int` }).from(listingImages).where(eq(listingImages.listingId, listing.id))
      if (photoCount.count + demoPhotos.length > 12) throw new OwnerError(409, "A listing can have up to 12 photos.")
      if (demoPhotos.length) await tx.insert(listingImages).values(demoPhotos.map((name, index) => ({
        listingId: listing.id, position: last.position + 1 + index, url: `https://rentit-demo.invalid/equipment/${name}.webp`, alt: values.title,
      })))
    }
    if (id && target?.draft) await tx.delete(listingDrafts).where(and(eq(listingDrafts.id, id), eq(listingDrafts.ownerId, ownerId)))
    await audit(tx, ownerId, listing.id, current ? "LISTING_EDITED" : "LISTING_PUBLISHED")
    return listing
  })
}

export async function setListingState(id: string, input: unknown) {
  const { id: ownerId } = await requireUser()
  const { state } = z.strictObject({ state: z.enum(["PUBLISHED", "PAUSED", "ARCHIVED"]) }).parse(input)
  return db.transaction(async (tx) => {
    await assertMarketplaceEnabled(ownerId, tx)
    const row = await ownedListing(tx, z.uuid().parse(id), ownerId)
    if (row.state === "ARCHIVED" && state !== "ARCHIVED") throw new OwnerError(409, "Archived listings cannot be reopened.")
    if (state === "PUBLISHED") {
      if (row.moderatedAt) throw new OwnerError(409, "This listing is restricted by moderation.")
      await validateCategory(tx, row.categoryId)
      if (row.depositMinor < 1) throw new OwnerError(400, "Set a refundable deposit before publishing.")
    }
    await tx.update(listings).set({ state, published: state === "PUBLISHED", updatedAt: new Date() }).where(mine(id, ownerId))
    await audit(tx, ownerId, id, `LISTING_${state}`)
    return { id }
  })
}

export async function changeAvailability(id: string, input: unknown) {
  const { id: ownerId } = await requireUser()
  const change = z.discriminatedUnion("action", [
    z.strictObject({ action: z.literal("block"), startDate: z.iso.date(), endDate: z.iso.date() }),
    z.strictObject({ action: z.literal("remove"), blockId: z.uuid() }),
  ]).parse(input)
  return db.transaction(async (tx) => {
    await assertMarketplaceEnabled(ownerId, tx)
    const listing = await ownedListing(tx, z.uuid().parse(id), ownerId)
    if (listing.state === "ARCHIVED") throw new OwnerError(409, "Archived listings can’t be edited.")
    if (change.action === "remove") {
      const [block] = await tx.delete(listingBlocks).where(and(eq(listingBlocks.listingId, id), eq(listingBlocks.id, change.blockId))).returning()
      if (!block) throw unavailable()
    } else {
      const { startDate, endDate } = change
      if (startDate < todayInKarachi() || endDate <= startDate) throw new OwnerError(400, "Choose a future date range with an end after its start.")
      const reservation = await tx.select({ id: bookings.id }).from(bookings).where(and(
        eq(bookings.listingId, id), sql`${bookings.status} IN ${bookingStatuses}`,
        sql`${bookings.startDate} < ${endDate}::date AND ${bookings.endDate} > ${startDate}::date`,
      )).limit(1)
      if (reservation.length) throw new OwnerError(409, "These dates overlap an accepted or active rental.")
      const existing = await tx.select({ id: listingBlocks.id }).from(listingBlocks).where(and(
        eq(listingBlocks.listingId, id),
        sql`${listingBlocks.startDate} < ${endDate}::date AND ${listingBlocks.endDate} > ${startDate}::date`,
      )).limit(1)
      if (existing.length) throw new OwnerError(409, "These dates are already blocked.")
      await tx.insert(listingBlocks).values({ listingId: id, startDate, endDate })
    }
    await audit(tx, ownerId, id, "LISTING_AVAILABILITY_CHANGED")
    return { id }
  })
}

export async function removeListingImage(id: string, imageId: string) {
  const { id: ownerId } = await requireUser()
  return db.transaction(async (tx) => {
    await assertMarketplaceEnabled(ownerId, tx)
    const listing = await ownedListing(tx, z.uuid().parse(id), ownerId)
    if (listing.state === "ARCHIVED") throw new OwnerError(409, "Archived listings can’t be edited.")
    const [image] = await tx.delete(listingImages).where(and(eq(listingImages.listingId, id), eq(listingImages.id, z.uuid().parse(imageId)))).returning()
    if (!image) throw unavailable()
    await tx.update(listings).set({ updatedAt: new Date() }).where(mine(id, ownerId))
    await audit(tx, ownerId, id, "LISTING_IMAGE_REMOVED")
    return { id }
  })
}

export async function authorizeListingImage(id: string) {
  const { id: ownerId } = await requireMarketplaceUser()
  const [listing] = await db.select({ id: listings.id }).from(listings).where(and(mine(z.uuid().parse(id), ownerId),
    sql`${listings.state} IS DISTINCT FROM 'ARCHIVED'`))
  if (!listing) throw unavailable()
}

export async function attachUploadedImage(id: string, url: string) {
  const { id: ownerId } = await requireUser()
  return db.transaction(async (tx) => {
    await assertMarketplaceEnabled(ownerId, tx)
    const listing = await ownedListing(tx, z.uuid().parse(id), ownerId)
    if (listing.state === "ARCHIVED") throw new OwnerError(409, "Archived listings can’t be edited.")
    const [images] = await tx.select({
      last: sql<number>`coalesce(max(${listingImages.position}), -1)::int`,
      count: sql<number>`count(*)::int`,
    }).from(listingImages).where(eq(listingImages.listingId, id))
    if (images.count >= 12) throw new OwnerError(409, "A listing can have up to 12 photos.")
    await tx.insert(listingImages).values({ listingId: id, url, alt: listing.title, position: images.last + 1 })
    await audit(tx, ownerId, id, "LISTING_IMAGE_ADDED")
    return { id }
  })
}

export async function saveBusiness(input: unknown, id?: string) {
  const { id: ownerId } = await requireUser()
  const { cityId, ...fields } = businessFields.parse(input)
  return db.transaction(async (tx) => {
    await assertMarketplaceEnabled(ownerId, tx)
    await validateLocation(tx, cityId, fields.neighborhoodId)
    const slug = `${fields.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 54) || "business"}-${crypto.randomUUID()}`
    const [business] = id ? await tx.update(businesses).set({ ...fields, updatedAt: new Date() })
      .where(and(eq(businesses.id, z.uuid().parse(id)), eq(businesses.ownerId, ownerId))).returning({ id: businesses.id, slug: businesses.slug })
      : await tx.insert(businesses).values({ ...fields, slug, ownerId }).returning({ id: businesses.id, slug: businesses.slug })
    if (!business) throw new OwnerError(404, "Business unavailable.")
    await audit(tx, ownerId, business.id, id ? "BUSINESS_UPDATED" : "BUSINESS_CREATED")
    return business
  })
}

export async function ownerDashboard() {
  const { id } = await requireUser()
  const [inventory, drafts, companies, [stats], activity] = await Promise.all([
    db.select({ id: listings.id, title: listings.title, state: listings.state, published: listings.published, moderatedAt: listings.moderatedAt })
      .from(listings).where(eq(listings.ownerId, id)).orderBy(desc(listings.updatedAt)).limit(200),
    db.select().from(listingDrafts).where(eq(listingDrafts.ownerId, id)).orderBy(desc(listingDrafts.updatedAt)).limit(100),
    db.select().from(businesses).where(eq(businesses.ownerId, id)).limit(100),
    db.select({
      incoming: sql<number>`count(*) filter (where ${bookings.status} = 'REQUESTED')::int`,
      current: sql<number>`count(*) filter (where ${bookings.status} IN ${bookingStatuses})::int`,
      completed: sql<number>`count(*) filter (where ${bookings.status} = 'COMPLETED')::int`,
      earnings: sql<string>`coalesce(sum(${bookings.dailyRateMinor}::bigint * (${bookings.endDate} - ${bookings.startDate})) filter (where ${bookings.status} = 'COMPLETED'), 0)::text`,
    }).from(bookings).where(eq(bookings.ownerId, id)),
    db.select({ id: bookings.id, title: listings.title, status: bookings.status, startDate: bookings.startDate, endDate: bookings.endDate })
      .from(bookings).innerJoin(listings, eq(bookings.listingId, listings.id)).where(and(eq(bookings.ownerId, id),
        sql`${bookings.status} IN ('REQUESTED', 'ACCEPTED', 'DEPOSIT_RECORDED', 'PICKED_UP', 'RETURNED', 'DISPUTED', 'COMPLETED')`))
      .orderBy(desc(bookings.createdAt)).limit(30),
  ])
  return { inventory, drafts, companies, stats, activity }
}

export async function ownerEditor(id: string) {
  const { id: ownerId } = await requireUser()
  if (!z.uuid().safeParse(id).success) return null
  const [[listing], [draft]] = await Promise.all([
    db.select({ listing: listings, cityId: neighborhoods.cityId }).from(listings)
      .innerJoin(neighborhoods, eq(neighborhoods.id, listings.neighborhoodId)).where(mine(id, ownerId)),
    db.select().from(listingDrafts).where(and(eq(listingDrafts.id, id), eq(listingDrafts.ownerId, ownerId))),
  ])
  if (draft) return { kind: "draft" as const, data: draft.data as DraftFields }
  if (!listing) return null
  const [images, blocks, reservations] = await Promise.all([
    db.select().from(listingImages).where(eq(listingImages.listingId, id)).orderBy(listingImages.position).limit(12),
    db.select().from(listingBlocks).where(and(eq(listingBlocks.listingId, id), gt(listingBlocks.endDate, todayInKarachi()))).orderBy(listingBlocks.startDate).limit(100),
    db.select({ startDate: bookings.startDate, endDate: bookings.endDate }).from(bookings).where(and(
      eq(bookings.listingId, id), gt(bookings.endDate, todayInKarachi()), sql`${bookings.status} IN ${bookingStatuses}`,
    )).orderBy(bookings.startDate).limit(100),
  ])
  return { kind: "listing" as const, ...listing, images, blocks, reservations }
}

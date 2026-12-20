import "server-only"

import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm"
import { z } from "zod"
import { AccessError, requireAdministrator } from "@/lib/auth/access"
import { db } from "@/lib/db"
import {
  administrators, auditLogs, bookingEvents, bookings, businesses, categories, demoVerifications,
  depositRecords, disputeStatements, disputes, handovers, listingImages, listingReports, listings,
  profiles, rentalActions, rentalEvidence, rentalTerms, user,
} from "@/lib/db/schema"
import { rentalPrice } from "@/lib/marketplace/rental-pricing"

const search = z.string().trim().max(80).catch("")
const page = z.coerce.number().int().min(1).max(1000).catch(1)
const reason = z.string().trim().min(5).max(2000)
type Resource = "users" | "listings" | "reports"

export class ModerationError extends Error {
  constructor(readonly status: 404 | 409, message: string) { super(message) }
}

function pattern(value: string) {
  return `%${value.replace(/[\\_%]/g, "\\$&")}%`
}

export async function adminOverview() {
  await requireAdministrator()
  const [counts, recent] = await Promise.all([
    db.execute(sql`
      SELECT
        (SELECT count(*)::int FROM auth_user) AS users,
        (SELECT count(*)::int FROM listings l WHERE l.published AND l.moderated_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM profiles p WHERE p.user_id = l.owner_id AND p.restricted_at IS NOT NULL)) AS listings,
        (SELECT count(*)::int FROM bookings WHERE status IN ('ACCEPTED','DEPOSIT_RECORDED','PICKED_UP','RETURNED','DISPUTED')) AS active,
        (SELECT count(*)::int FROM bookings WHERE status = 'COMPLETED') AS completed,
        (SELECT count(*)::int FROM disputes WHERE status = 'OPEN') AS disputes,
        (SELECT count(*)::int FROM deposit_records WHERE method = 'SIMULATED') AS simulated
    `),
    db.select({ id: auditLogs.id, action: auditLogs.action, reason: auditLogs.reason,
      entityId: auditLogs.entityId, subjectUserId: auditLogs.subjectUserId, createdAt: auditLogs.createdAt })
      .from(auditLogs).where(sql`${auditLogs.reason} is not null`)
      .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id)).limit(30),
  ])
  return { stats: counts.rows[0], recent }
}

export async function adminUsers(params: unknown) {
  await requireAdministrator()
  const { q, p } = z.object({ q: search, p: page }).parse(params)
  const match = pattern(q)
  const rows = await db.select({
    id: user.id, name: user.name, email: user.email, joined: user.createdAt, emailVerified: user.emailVerified,
    restrictedAt: profiles.restrictedAt, ownerType: profiles.ownerType,
    demoVerifiedAt: demoVerifications.verifiedAt, admin: sql<boolean>`${administrators.userId} is not null`,
  }).from(user).leftJoin(profiles, eq(profiles.userId, user.id))
    .leftJoin(demoVerifications, eq(demoVerifications.userId, user.id))
    .leftJoin(administrators, eq(administrators.userId, user.id))
    .where(q ? or(ilike(user.name, match), ilike(user.email, match)) : undefined)
    .orderBy(desc(user.createdAt), asc(user.id)).limit(31).offset((p - 1) * 30)
  return { rows: rows.slice(0, 30), q, p, more: rows.length > 30 }
}

export async function adminInventory(params: unknown) {
  await requireAdministrator()
  const { q, p } = z.object({ q: search, p: page }).parse(params)
  const match = pattern(q)
  const [rows, reports] = await Promise.all([
    db.select({
      id: listings.id, title: listings.title, description: listings.description, published: listings.published,
      state: listings.state, moderatedAt: listings.moderatedAt, ownerId: user.id, ownerName: user.name,
      displayName: listings.publicOwnerName, ownerRestricted: profiles.restrictedAt,
      business: businesses.name, businessSlug: businesses.slug, category: categories.name,
    }).from(listings).innerJoin(user, eq(listings.ownerId, user.id))
      .innerJoin(categories, eq(listings.categoryId, categories.id)).leftJoin(profiles, eq(profiles.userId, user.id))
      .leftJoin(businesses, eq(listings.businessId, businesses.id))
      .where(q ? or(ilike(listings.title, match), ilike(user.name, match), ilike(businesses.name, match)) : undefined)
      .orderBy(desc(listings.updatedAt), asc(listings.id)).limit(31).offset((p - 1) * 30),
    db.select({ id: listingReports.id, title: listings.title, listingId: listings.id, reason: listingReports.reason, createdAt: listingReports.createdAt })
      .from(listingReports).innerJoin(listings, eq(listingReports.listingId, listings.id))
      .where(sql`${listingReports.reviewedAt} is null`).orderBy(asc(listingReports.createdAt)).limit(50),
  ])
  const items = rows.slice(0, 30)
  const ids = items.map(({ id }) => id)
  const photos = ids.length ? await db.selectDistinctOn([listingImages.listingId], {
    listingId: listingImages.listingId, url: listingImages.url,
  }).from(listingImages).where(inArray(listingImages.listingId, ids)).orderBy(listingImages.listingId, listingImages.position) : []
  const covers = new Map(photos.map(({ listingId, url }) => [listingId, url]))
  return { rows: items.map((item) => ({ ...item, cover: covers.get(item.id) })), reports, q, p, more: rows.length > 30 }
}

export async function administer(resource: Resource, input: unknown) {
  const admin = await requireAdministrator()
  const { id, action, reason: explanation } = z.strictObject({
    id: resource === "users" ? z.string().min(1).max(128) : z.uuid(),
    action: resource === "reports" ? z.literal("review") : z.enum(["restrict", "restore"]),
    reason,
  }).parse(input)

  return db.transaction(async (tx) => {
    const [membership] = await tx.select({ id: administrators.userId }).from(administrators)
      .where(eq(administrators.userId, admin.id)).for("share")
    if (!membership) throw new AccessError(403)
    const now = new Date()
    const restrictedAt = action === "restrict" ? now : null
    if (resource === "users") {
      const [target] = await tx.select({ id: profiles.userId, restriction: profiles.restrictedAt }).from(profiles)
        .where(eq(profiles.userId, id)).for("update")
      if (!target) throw new ModerationError(404, "User unavailable.")
      const [protectedUser] = await tx.select({ id: administrators.userId }).from(administrators)
        .where(eq(administrators.userId, id)).limit(1)
      if (protectedUser) throw new AccessError(403, "Administrator accounts require operator management.")
      if (Boolean(target.restriction) === Boolean(restrictedAt)) throw new ModerationError(409, "This account already has the requested status.")
      await tx.update(profiles).set({ restrictedAt, updatedAt: now }).where(eq(profiles.userId, id))
    } else if (resource === "listings") {
      const [target] = await tx.select({ id: listings.id, restriction: listings.moderatedAt }).from(listings)
        .where(eq(listings.id, id)).for("update")
      if (!target) throw new ModerationError(404, "Listing unavailable.")
      if (Boolean(target.restriction) === Boolean(restrictedAt)) throw new ModerationError(409, "This listing already has the requested status.")
      await tx.update(listings).set({ moderatedAt: restrictedAt, updatedAt: now }).where(eq(listings.id, id))
    } else {
      const [report] = await tx.update(listingReports).set({ reviewedAt: now }).where(and(
        eq(listingReports.id, id), sql`${listingReports.reviewedAt} is null`,
      )).returning({ id: listingReports.id })
      if (!report) throw new ModerationError(404, "Open report unavailable.")
    }
    await tx.insert(auditLogs).values({
      actorId: admin.id, entityId: resource === "users" ? crypto.randomUUID() : id,
      subjectUserId: resource === "users" ? id : null,
      action: `${resource.toUpperCase()}_${action.toUpperCase()}`, reason: explanation,
    })
    return { saved: true }
  })
}

export async function adminDisputes() {
  await requireAdministrator()
  return db.select({ id: disputes.id, bookingId: bookings.id, title: listings.title,
    category: disputes.category, status: disputes.status, createdAt: disputes.createdAt })
    .from(disputes).innerJoin(bookings, eq(bookings.id, disputes.bookingId))
    .innerJoin(listings, eq(listings.id, bookings.listingId))
    .orderBy(sql`(${disputes.status} = 'OPEN') desc`, desc(disputes.createdAt)).limit(75)
}

export async function adminDispute(id: string) {
  await requireAdministrator()
  if (!z.uuid().safeParse(id).success) return null
  const [row] = await db.select({
    dispute: disputes, booking: bookings, title: listings.title, method: rentalTerms.method, feeBps: rentalTerms.feeBps,
  }).from(disputes).innerJoin(bookings, eq(bookings.id, disputes.bookingId))
    .innerJoin(listings, eq(listings.id, bookings.listingId))
    .leftJoin(rentalTerms, eq(rentalTerms.bookingId, bookings.id)).where(eq(disputes.id, id))
  if (!row) return null

  const bookingId = row.booking.id
  const [events, ledger, statements, handover, evidence, [deposit]] = await Promise.all([
    db.select({ status: bookingEvents.status, createdAt: bookingEvents.createdAt }).from(bookingEvents)
      .where(eq(bookingEvents.bookingId, bookingId)).orderBy(bookingEvents.createdAt).limit(100),
    db.select().from(rentalActions).where(eq(rentalActions.bookingId, bookingId)).orderBy(rentalActions.createdAt).limit(100),
    db.select().from(disputeStatements).where(eq(disputeStatements.disputeId, id)).orderBy(disputeStatements.createdAt),
    db.select().from(handovers).where(eq(handovers.bookingId, bookingId)).orderBy(handovers.createdAt),
    row.dispute.status !== "OPEN" ? [] : db.select({ id: rentalEvidence.id, purpose: rentalEvidence.purpose })
      .from(rentalEvidence).where(eq(rentalEvidence.bookingId, bookingId)).limit(6),
    db.select().from(depositRecords).where(eq(depositRecords.bookingId, bookingId)).limit(1),
  ])
  return { ...row, events, ledger, statements, handover, evidence, deposit,
    price: rentalPrice(row.booking.startDate, row.booking.endDate,
      row.booking.dailyRateMinor, row.booking.depositMinor, row.feeBps ?? 0) }
}

import "server-only"

import { and, asc, desc, eq, gt, inArray, isNull, lt, or, sql } from "drizzle-orm"
import { z } from "zod"
import { AccessError, requireAdministrator, requireUser } from "@/lib/auth/access"
import { db } from "@/lib/db"
import {
  administrators, auditLogs, bookingEvents, bookings, categories, demoVerifications, depositRecords, disputeStatements, disputes,
  handovers, listingBlocks, listings, rentalActions, rentalEvidence, rentalTerms,
} from "@/lib/db/schema"
import { assertMarketplaceEnabled, publiclyUnrestricted } from "./restrictions"
import { todayInKarachi } from "./presentation"
import { depositModes, issueCategories, rentalPrice } from "./rental-pricing"

export class BookingError extends Error {
  constructor(readonly status: 404 | 409, message: string) { super(message) }
}

const requestSchema = z.strictObject({
  listingId: z.uuid(),
  startDate: z.iso.date(),
  endDate: z.iso.date(),
  method: z.enum(depositModes).default("DIRECT_ARRANGEMENT"),
  quoteVersion: z.string().max(100).optional(),
}).refine(({ startDate }) => startDate >= todayInKarachi())
  .refine(({ startDate, endDate }) => {
    const days = rentalPrice(startDate, endDate, 0, 0, 0).days
    return days > 0 && days <= 365
  })

type Status = typeof bookings.$inferSelect.status
type Booking = typeof bookings.$inferSelect
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
const blockStatuses: Status[] = ["ACCEPTED", "DEPOSIT_RECORDED", "PICKED_UP", "RETURNED", "DISPUTED"]
const requestStatuses: Status[] = ["REQUESTED", ...blockStatuses]

function bookingForUser(id: string, userId: string) {
  return and(eq(bookings.id, id), or(eq(bookings.renterId, userId), eq(bookings.ownerId, userId)))
}

function simulatedFeeBps() {
  return z.coerce.number().int().min(0).max(10000).parse(process.env.RENTIT_SIMULATED_FEE_BPS ?? 250)
}

export async function listMyBookings() {
  const user = await requireUser()
  const rows = await db.select({
    id: bookings.id, listingId: listings.id, title: listings.title, status: bookings.status,
    startDate: bookings.startDate, endDate: bookings.endDate, terms: rentalTerms.method,
    dailyRateMinor: bookings.dailyRateMinor, depositMinor: bookings.depositMinor, ownerId: bookings.ownerId,
  }).from(bookings).innerJoin(listings, eq(bookings.listingId, listings.id))
    .leftJoin(rentalTerms, eq(rentalTerms.bookingId, bookings.id))
    .where(or(eq(bookings.renterId, user.id), eq(bookings.ownerId, user.id)))
    .orderBy(desc(bookings.createdAt)).limit(50)
  return rows.map(({ ownerId, ...booking }) => ({ ...booking, role: ownerId === user.id ? "owner" : "renter" }))
}

export async function getPrivateBooking(bookingId: unknown) {
  const user = await requireUser()
  const id = z.uuid().parse(bookingId)
  const [booking] = await db.select().from(bookings).where(bookingForUser(id, user.id))
  if (!booking) throw new BookingError(404, "Booking unavailable.")
  return booking
}

async function quote(tx: Tx, request: z.infer<typeof requestSchema>, renterId: string) {
  const [listing] = await tx.select({
    ownerId: listings.ownerId, dailyRateMinor: listings.dailyRateMinor, depositMinor: listings.depositMinor,
    currency: listings.currency,
  }).from(listings).innerJoin(categories, eq(categories.id, listings.categoryId))
    .where(and(eq(listings.id, request.listingId), eq(listings.published, true),
      eq(listings.demonstration, false), isNull(listings.moderatedAt), publiclyUnrestricted(), eq(categories.bookingEnabled, true))).for("share")
  if (!listing) throw new BookingError(404, "Listing unavailable for booking.")
  if (listing.ownerId === renterId) throw new AccessError(403)
  await assertMarketplaceEnabled(renterId, tx)
  if (listing.depositMinor < 1) throw new BookingError(409, "This listing needs a refundable deposit before it can be booked.")

  const [reservation, ownerBlock] = await Promise.all([
    tx.select({ id: bookings.id }).from(bookings).where(and(eq(bookings.listingId, request.listingId),
      inArray(bookings.status, blockStatuses), lt(bookings.startDate, request.endDate), gt(bookings.endDate, request.startDate))).limit(1),
    tx.select({ id: listingBlocks.id }).from(listingBlocks).where(and(eq(listingBlocks.listingId, request.listingId),
      lt(listingBlocks.startDate, request.endDate), gt(listingBlocks.endDate, request.startDate))).limit(1),
  ])
  if (reservation.length || ownerBlock.length) throw new BookingError(409, "The listing is unavailable for these dates.")
  const feeBps = request.method === "SIMULATED" ? simulatedFeeBps() : 0
  return { listing, feeBps, version: [listing.dailyRateMinor, listing.depositMinor, feeBps].join("."), price: rentalPrice(request.startDate, request.endDate, listing.dailyRateMinor, listing.depositMinor, feeBps) }
}

export async function quoteBooking(input: unknown) {
  const user = await requireUser()
  const request = requestSchema.parse(input)
  return db.transaction(async (tx) => {
    const result = await quote(tx, request, user.id)
    return { ...result.price, version: result.version }
  })
}

export async function requestBooking(input: unknown) {
  const { id: renterId } = await requireUser()
  const { method, quoteVersion, ...dates } = requestSchema.parse(input)

  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${JSON.stringify([renterId, dates.listingId])}, 0))`)
    const [prior] = await tx.select({ booking: bookings, terms: rentalTerms }).from(bookings)
      .leftJoin(rentalTerms, eq(rentalTerms.bookingId, bookings.id))
      .where(and(eq(bookings.renterId, renterId), eq(bookings.listingId, dates.listingId),
        eq(bookings.startDate, dates.startDate), eq(bookings.endDate, dates.endDate), inArray(bookings.status, requestStatuses))).limit(1)
    if (prior) {
      if ((prior.terms?.method ?? "DIRECT_ARRANGEMENT") !== method) throw new BookingError(409, "You already have a request for these dates.")
      return { ...prior.booking, price: rentalPrice(dates.startDate, dates.endDate, prior.booking.dailyRateMinor, prior.booking.depositMinor, prior.terms?.feeBps ?? 0) }
    }
    const { listing, feeBps, price, version } = await quote(tx, { ...dates, method }, renterId)
    if (quoteVersion && quoteVersion !== version) throw new BookingError(409, "The price changed. Review checkout again.")
    const [booking] = await tx.insert(bookings).values({ ...dates, ...listing, renterId }).returning()
    await tx.insert(rentalTerms).values({ bookingId: booking.id, method, feeBps })
    await tx.insert(bookingEvents).values({ bookingId: booking.id, actorId: renterId, status: "REQUESTED" })
    await appendAction(tx, booking.id, renterId, "DEPOSIT_COMMITTED")
    return { ...booking, price }
  })
}

async function updateStatus(tx: Tx, booking: Booking, actorId: string, status: Status) {
  const [updated] = await tx.update(bookings).set({ status, updatedAt: new Date() })
    .where(eq(bookings.id, booking.id)).returning()
  await tx.insert(bookingEvents).values({ bookingId: booking.id, actorId, status })
  return updated
}

async function lockedBooking(tx: Tx, id: string, userId: string) {
  const [booking] = await tx.select().from(bookings).where(bookingForUser(id, userId)).for("update")
  if (!booking) throw new BookingError(404, "Booking unavailable.")
  return booking
}

function wrongState(): never {
  throw new BookingError(409, "That action is unavailable at this stage.")
}

const transitionSchema = z.discriminatedUnion("status", [
  z.strictObject({ status: z.enum(["ACCEPTED", "REJECTED", "CANCELLED"]) }),
  z.strictObject({ status: z.literal("DISPUTED"), category: z.enum(issueCategories).default("Other"), reason: z.string().trim().min(3).max(2000) }),
])

export async function transitionBooking(bookingId: unknown, input: unknown) {
  const user = await requireUser()
  const id = z.uuid().parse(bookingId)
  const transition = transitionSchema.parse(input)
  return db.transaction(async (tx) => {
    const booking = await lockedBooking(tx, id, user.id)
    const { status } = transition
    const [commitment] = booking.status === "ACCEPTED" && (status === "CANCELLED" || status === "DISPUTED")
      ? await tx.select({ kind: rentalActions.kind }).from(rentalActions)
        .where(and(eq(rentalActions.bookingId, id), eq(rentalActions.kind, "DEPOSIT_ACK"))).limit(1)
      : []
    if (status === "ACCEPTED" || status === "REJECTED") {
      if (booking.ownerId !== user.id) throw new AccessError(403)
      if (booking.status !== "REQUESTED") wrongState()
    } else if (status === "CANCELLED") {
      if (booking.status !== "REQUESTED" && booking.status !== "ACCEPTED") wrongState()
      if (booking.status === "REQUESTED" && booking.renterId !== user.id) throw new AccessError(403)
      if (commitment) throw new BookingError(409, "A deposit acknowledgement is on record. Report an issue to request cancellation.")
    } else if (transition.status === "DISPUTED") {
      if (!commitment && !["DEPOSIT_RECORDED", "PICKED_UP", "RETURNED"].includes(booking.status)) wrongState()
      const [active] = await tx.select().from(disputes).where(and(eq(disputes.bookingId, id), eq(disputes.status, "OPEN")))
      if (active) throw new BookingError(409, "This rental already has a dispute case.")
      await tx.insert(disputes).values({
        bookingId: id, openedBy: user.id, reason: transition.reason, category: transition.category, priorStatus: booking.status,
      })
    }
    return updateStatus(tx, booking, user.id, status)
  })
}

async function appendAction(tx: Tx, bookingId: string, actorId: string, kind: string, details?: { checklist?: string; damage?: string }) {
  const [entry] = await tx.insert(rentalActions).values({ bookingId, actorId, kind, ...details })
    .onConflictDoNothing().returning({ kind: rentalActions.kind })
  if (!entry) throw new BookingError(409, "You already recorded this action.")
}

async function acknowledge(tx: Tx, booking: Booking, actorId: string, kind: string, details?: { checklist?: string; damage?: string }) {
  await appendAction(tx, booking.id, actorId, kind, details)
  const parties = await tx.select({ actor: rentalActions.actorId }).from(rentalActions)
    .where(and(eq(rentalActions.bookingId, booking.id), eq(rentalActions.kind, kind),
      inArray(rentalActions.actorId, [booking.ownerId, booking.renterId])))
  return parties.length === 2
}

const workflowSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.enum(["DEPOSIT_ACK", "RELEASE_ACK"]) }),
  z.strictObject({ action: z.enum(["PICKUP_ACK", "RETURN_ACK"]), condition: z.literal(true),
    accessories: z.literal(true), damage: z.string().trim().max(1000) }),
])

export async function bookingWorkflow(bookingId: unknown, input: unknown) {
  const user = await requireUser()
  const id = z.uuid().parse(bookingId)
  const choice = workflowSchema.parse(input)

  return db.transaction(async (tx) => {
    const booking = await lockedBooking(tx, id, user.id)
    const [terms] = await tx.select().from(rentalTerms).where(eq(rentalTerms.bookingId, id))
    const [deposit] = await tx.select().from(depositRecords).where(eq(depositRecords.bookingId, id))
    const method = terms?.method ?? deposit?.method ?? "DIRECT_ARRANGEMENT"

    if (choice.action === "DEPOSIT_ACK") {
      if (booking.status !== "ACCEPTED" || booking.depositMinor < 1) wrongState()
      if (!await acknowledge(tx, booking, user.id, choice.action)) return booking
      await tx.insert(depositRecords).values({
        bookingId: id, recordedBy: user.id, method, amountMinor: booking.depositMinor, currency: booking.currency,
      })
      await appendAction(tx, id, user.id, "DEPOSIT_RECEIVED")
      return updateStatus(tx, booking, user.id, "DEPOSIT_RECORDED")
    }

    if (choice.action === "RELEASE_ACK") {
      if (booking.status !== "RETURNED" || !deposit) wrongState()
      if (!await acknowledge(tx, booking, user.id, choice.action)) return booking
      await appendAction(tx, id, user.id, "DEPOSIT_RELEASED")
      return updateStatus(tx, booking, user.id, "COMPLETED")
    }

    if (choice.action !== "PICKUP_ACK" && choice.action !== "RETURN_ACK") wrongState()
    const pickup = choice.action === "PICKUP_ACK"
    if (booking.status !== (pickup ? "DEPOSIT_RECORDED" : "PICKED_UP") || !deposit || deposit.amountMinor < 1) wrongState()
    if (pickup) {
      const verified = await tx.select({ id: demoVerifications.userId }).from(demoVerifications)
        .where(inArray(demoVerifications.userId, [booking.renterId, booking.ownerId]))
      if (verified.length !== 2) throw new BookingError(409, "Both participants must complete the demo verification before pickup.")
    }
    const [item] = await tx.select({ condition: listings.condition, accessories: listings.accessories })
      .from(listings).where(eq(listings.id, booking.listingId))
    const details = {
      checklist: `Condition and accessories reviewed · Listed condition: ${item.condition ?? "unspecified"} · Accessories: ${item.accessories || "unspecified"}`,
      damage: choice.damage,
    }
    if (!await acknowledge(tx, booking, user.id, choice.action, details)) return booking
    await tx.insert(handovers).values({ bookingId: id, recordedBy: user.id, kind: pickup ? "PICKUP" : "RETURN" })
    return updateStatus(tx, booking, user.id, pickup ? "PICKED_UP" : "RETURNED")
  })
}

export async function verifySyntheticIdentity(input: unknown) {
  const user = await requireUser()
  z.strictObject({ synthetic: z.literal(true) }).parse(input)
  await db.insert(demoVerifications).values({ userId: user.id }).onConflictDoNothing()
  return { verified: true }
}

export async function rentalDetail(bookingId: unknown) {
  const user = await requireUser()
  const booking = await getPrivateBooking(bookingId)
  const id = booking.id
  const [terms, listing, events, actions, verifications, dispute, deposit, evidence] = await Promise.all([
    db.select().from(rentalTerms).where(eq(rentalTerms.bookingId, id)),
    db.select({ title: listings.title, accessories: listings.accessories, condition: listings.condition }).from(listings).where(eq(listings.id, booking.listingId)),
    db.select({ status: bookingEvents.status, createdAt: bookingEvents.createdAt }).from(bookingEvents).where(eq(bookingEvents.bookingId, id)).orderBy(asc(bookingEvents.createdAt)).limit(100),
    db.select().from(rentalActions).where(eq(rentalActions.bookingId, id)).orderBy(asc(rentalActions.createdAt)).limit(100),
    db.select({ userId: demoVerifications.userId }).from(demoVerifications).where(inArray(demoVerifications.userId, [booking.renterId, booking.ownerId])),
    db.select({ id: disputes.id, category: disputes.category, reason: disputes.reason, status: disputes.status, resolution: disputes.resolutionReason })
      .from(disputes).where(eq(disputes.bookingId, id)).orderBy(desc(disputes.createdAt)).limit(20),
    db.select({ method: depositRecords.method }).from(depositRecords).where(eq(depositRecords.bookingId, id)),
    db.select({ id: rentalEvidence.id, purpose: rentalEvidence.purpose }).from(rentalEvidence).where(eq(rentalEvidence.bookingId, id)).limit(6),
  ])
  const statements = dispute.length ? await db.select().from(disputeStatements)
    .where(inArray(disputeStatements.disputeId, dispute.map(({ id }) => id))).orderBy(disputeStatements.createdAt) : []
  return {
    booking, listing: listing[0], events, actions, disputes: dispute, evidence, statements,
    method: terms[0]?.method ?? deposit[0]?.method ?? "DIRECT_ARRANGEMENT",
    owner: user.id === booking.ownerId, viewerId: user.id,
    selfVerified: verifications.some(({ userId }) => userId === user.id),
    bothVerified: verifications.length === 2,
    price: rentalPrice(booking.startDate, booking.endDate, booking.dailyRateMinor, booking.depositMinor, terms[0]?.feeBps ?? 0),
  }
}

export async function resolveDispute(bookingId: unknown, input: unknown) {
  const user = await requireAdministrator()
  const id = z.uuid().parse(bookingId)
  const { status, reason, disputeId } = z.strictObject({
    disputeId: z.uuid().optional(),
    status: z.enum(["COMPLETED", "CANCELLED", "RESUME"]),
    reason: z.string().trim().min(5).max(2000),
  }).parse(input)
  return db.transaction(async (tx) => {
    const [membership] = await tx.select({ id: administrators.userId }).from(administrators)
      .where(eq(administrators.userId, user.id)).for("share")
    if (!membership) throw new AccessError(403)
    const [booking] = await tx.select().from(bookings).where(eq(bookings.id, id)).for("update")
    if (!booking) throw new BookingError(404, "Booking unavailable.")
    if (booking.renterId === user.id || booking.ownerId === user.id) throw new AccessError(403)
    const [dispute] = await tx.select().from(disputes).where(and(eq(disputes.bookingId, id), eq(disputes.status, "OPEN")))
    if (!dispute || booking.status !== "DISPUTED" || (disputeId && dispute.id !== disputeId)) wrongState()
    if (status === "COMPLETED" && dispute.priorStatus !== "RETURNED") wrongState()
    if (status === "CANCELLED" && dispute.priorStatus !== "DEPOSIT_RECORDED" && dispute.priorStatus !== "ACCEPTED") wrongState()
    const next = status === "RESUME" ? dispute.priorStatus ?? "PICKED_UP" : status
    await tx.update(disputes).set({ status: "RESOLVED", resolvedAt: new Date(), resolutionReason: reason })
      .where(eq(disputes.id, dispute.id))
    if (status !== "RESUME") {
      await appendAction(tx, id, user.id, "DEPOSIT_ADMIN_DECISION")
      const [deposit] = await tx.select({ method: depositRecords.method }).from(depositRecords).where(eq(depositRecords.bookingId, id))
      if (deposit?.method === "SIMULATED") await appendAction(tx, id, user.id, "DEPOSIT_RELEASED")
    }
    await tx.insert(auditLogs).values({ actorId: user.id, action: `DISPUTE_${status}`, entityId: dispute.id, reason })
    return updateStatus(tx, booking, user.id, next)
  })
}

export async function addDisputeStatement(bookingId: string, input: unknown) {
  const actor = await requireUser()
  const id = z.uuid().parse(bookingId)
  const { statement } = z.strictObject({ statement: z.string().trim().min(5).max(2000) }).parse(input)
  return db.transaction(async (tx) => {
    const booking = await lockedBooking(tx, id, actor.id)
    if (booking.status !== "DISPUTED") wrongState()
    const [dispute] = await tx.select({ id: disputes.id }).from(disputes)
      .where(and(eq(disputes.bookingId, id), eq(disputes.status, "OPEN")))
    if (!dispute) wrongState()
    const [saved] = await tx.insert(disputeStatements).values({ disputeId: dispute.id, actorId: actor.id, statement })
      .onConflictDoNothing().returning({ id: disputeStatements.id })
    if (!saved) throw new BookingError(409, "Your statement is already on record.")
    return { recorded: true }
  })
}

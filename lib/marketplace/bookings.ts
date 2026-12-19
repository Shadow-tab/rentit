import "server-only"

import { and, desc, eq, or } from "drizzle-orm"
import { z } from "zod"
import { AccessError, requireAdministrator, requireUser } from "@/lib/auth/access"
import { todayInKarachi } from "./presentation"
import { db } from "@/lib/db"
import {
  auditLogs, bookingEvents, bookings, categories, depositRecords, disputes,
  handovers, listings,
} from "@/lib/db/schema"

export class BookingError extends Error {
  constructor(readonly status: 404 | 409, message: string) {
    super(message)
  }
}

const bookingIdSchema = z.uuid()
const requestSchema = z.strictObject({
  listingId: z.uuid(),
  startDate: z.iso.date(),
  endDate: z.iso.date(),
}).refine(({ startDate }) => startDate >= todayInKarachi(), { message: "Pickup date must be today or later." })
  .refine(({ startDate, endDate }) => startDate < endDate, { message: "End date must follow start date." })

const transitionSchema = z.discriminatedUnion("status", [
  z.strictObject({ status: z.enum(["ACCEPTED", "REJECTED", "CANCELLED", "PICKED_UP", "RETURNED", "COMPLETED"]) }),
  z.strictObject({ status: z.literal("DEPOSIT_RECORDED"), method: z.enum(["SIMULATED", "DIRECT_ARRANGEMENT"]) }),
  z.strictObject({ status: z.literal("DISPUTED"), reason: z.string().trim().min(1).max(2000) }),
])

type Status = typeof bookings.$inferSelect.status
const allowed: Record<Status, Partial<Record<Status, "owner" | "renter" | "either">>> = {
  REQUESTED: { ACCEPTED: "owner", REJECTED: "owner", CANCELLED: "renter" },
  ACCEPTED: { DEPOSIT_RECORDED: "owner", CANCELLED: "either" },
  DEPOSIT_RECORDED: { PICKED_UP: "owner", CANCELLED: "either", DISPUTED: "either" },
  PICKED_UP: { RETURNED: "owner", DISPUTED: "either" },
  RETURNED: { COMPLETED: "renter", DISPUTED: "either" },
  COMPLETED: {},
  CANCELLED: {},
  REJECTED: {},
  DISPUTED: {},
}

function bookingForUser(id: string, userId: string) {
  return and(eq(bookings.id, id), or(eq(bookings.renterId, userId), eq(bookings.ownerId, userId)))
}

export async function listMyBookings() {
  const user = await requireUser()
  const rows = await db.select({
    id: bookings.id, listingId: listings.id, title: listings.title, status: bookings.status,
    startDate: bookings.startDate, endDate: bookings.endDate,
    dailyRateMinor: bookings.dailyRateMinor, depositMinor: bookings.depositMinor, ownerId: bookings.ownerId,
  }).from(bookings).innerJoin(listings, eq(bookings.listingId, listings.id))
    .where(or(eq(bookings.renterId, user.id), eq(bookings.ownerId, user.id)))
    .orderBy(desc(bookings.createdAt)).limit(50)

  return rows.map(({ ownerId, ...booking }) => {
    const role = ownerId === user.id ? "owner" : "renter"
    const actions = Object.entries(allowed[booking.status]).filter(([, party]) => party === role || party === "either")
      .map(([status]) => status)
    return { ...booking, role, actions }
  })
}

export async function getPrivateBooking(bookingId: unknown) {
  const user = await requireUser()
  const id = bookingIdSchema.parse(bookingId)
  const [booking] = await db.select().from(bookings).where(bookingForUser(id, user.id))
  if (!booking) throw new BookingError(404, "Booking unavailable.")
  return booking
}

export async function requestBooking(input: unknown) {
  const user = await requireUser()
  const request = requestSchema.parse(input)

  return db.transaction(async (tx) => {
    const [listing] = await tx.select({
      ownerId: listings.ownerId,
      dailyRateMinor: listings.dailyRateMinor,
      depositMinor: listings.depositMinor,
      currency: listings.currency,
    }).from(listings).innerJoin(categories, eq(categories.id, listings.categoryId))
      .where(and(eq(listings.id, request.listingId), eq(listings.published, true), eq(listings.demonstration, false), eq(categories.bookingEnabled, true)))
      .for("share")
    if (!listing) throw new BookingError(404, "Listing unavailable for booking.")
    if (listing.ownerId === user.id) throw new AccessError(403)

    const [booking] = await tx.insert(bookings).values({ ...request, ...listing, renterId: user.id }).returning()
    await tx.insert(bookingEvents).values({ bookingId: booking.id, actorId: user.id, status: booking.status })
    return booking
  })
}

export async function transitionBooking(bookingId: unknown, input: unknown) {
  const user = await requireUser()
  const id = bookingIdSchema.parse(bookingId)
  const transition = transitionSchema.parse(input)
  const { status } = transition

  return db.transaction(async (tx) => {
    const [booking] = await tx.select().from(bookings).where(bookingForUser(id, user.id)).for("update")
    if (!booking) throw new BookingError(404, "Booking unavailable.")
    const permission = allowed[booking.status][status]
    if (!permission) throw new BookingError(409, "That booking transition is unavailable.")
    const party = booking.ownerId === user.id ? "owner" : "renter"
    if (permission !== "either" && permission !== party) throw new AccessError(403)

    const [updated] = await tx.update(bookings).set({ status, updatedAt: new Date() })
      .where(eq(bookings.id, id)).returning()
    if (status === "DEPOSIT_RECORDED") {
      await tx.insert(depositRecords).values({
        bookingId: id, method: transition.method, recordedBy: user.id,
        amountMinor: booking.depositMinor, currency: booking.currency,
      })
    }
    if (status === "PICKED_UP" || status === "RETURNED") {
      await tx.insert(handovers).values({
        bookingId: id, kind: status === "PICKED_UP" ? "PICKUP" : "RETURN", recordedBy: user.id,
      })
    }
    if (status === "DISPUTED") {
      await tx.insert(disputes).values({ bookingId: id, reason: transition.reason, openedBy: user.id })
    }
    await tx.insert(bookingEvents).values({ bookingId: id, actorId: user.id, status })
    return updated
  })
}

export async function resolveDispute(bookingId: unknown, input: unknown) {
  const user = await requireAdministrator()
  const id = bookingIdSchema.parse(bookingId)
  const { status } = z.strictObject({ status: z.enum(["COMPLETED", "CANCELLED"]) }).parse(input)

  return db.transaction(async (tx) => {
    const [booking] = await tx.select({ id: bookings.id }).from(bookings).where(eq(bookings.id, id)).for("update")
    if (!booking) throw new BookingError(404, "Booking unavailable.")

    const now = new Date()
    const [dispute] = await tx.update(disputes).set({ status: "RESOLVED", resolvedAt: now })
      .where(and(eq(disputes.bookingId, id), eq(disputes.status, "OPEN"))).returning({ id: disputes.id })
    if (!dispute) throw new BookingError(409, "There is no open dispute.")
    const [updated] = await tx.update(bookings).set({ status, updatedAt: now }).where(eq(bookings.id, id)).returning()
    await tx.insert(bookingEvents).values({ bookingId: id, actorId: user.id, status })
    await tx.insert(auditLogs).values({ actorId: user.id, action: "DISPUTE_RESOLVED", entityId: id })
    return updated
  })
}

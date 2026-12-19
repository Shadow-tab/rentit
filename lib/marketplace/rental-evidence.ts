import "server-only"
import { and, eq, or } from "drizzle-orm"
import sharp from "sharp"
import { z } from "zod"
import { isAdministrator, requireUser } from "@/lib/auth/access"
import { db } from "@/lib/db"
import { bookings, disputes, rentalEvidence } from "@/lib/db/schema"
import { BookingError, getPrivateBooking } from "./bookings"

const purposes = z.enum(["PICKUP", "RETURN", "DISPUTE"])
const statuses = { PICKUP: "DEPOSIT_RECORDED", RETURN: "PICKED_UP", DISPUTE: "DISPUTED" } as const

export async function addRentalEvidence(bookingId: string, form: FormData) {
  const booking = await getPrivateBooking(bookingId)
  const user = await requireUser()
  const purpose = purposes.parse(form.get("purpose"))
  const file = form.get("photo")
  if (booking.status !== statuses[purpose]) throw new BookingError(409, "Evidence is unavailable at this stage.")
  if (!(file instanceof File) || file.size < 1 || file.size > 2_000_000) throw new BookingError(409, "Choose a still image up to 2 MB.")
  let encoded: string
  try {
    const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 4096 ** 2, failOn: "warning" })
    const meta = await image.metadata()
    if (!["jpeg", "png", "webp"].includes(meta.format ?? "") || !meta.width || !meta.height ||
      meta.width > 4096 || meta.height > 4096 || (meta.pages ?? 1) > 1) throw new Error()
    encoded = (await image.rotate().resize({ width: 1000, height: 1000, fit: "inside", withoutEnlargement: true }).webp({ quality: 75 }).toBuffer()).toString("base64")
    if (encoded.length > 800000) throw new Error()
  } catch {
    throw new BookingError(409, "Choose a valid still JPEG, PNG or WebP.")
  }

  return db.transaction(async (tx) => {
    const [active] = await tx.select({ status: bookings.status }).from(bookings)
      .where(and(eq(bookings.id, bookingId), or(eq(bookings.ownerId, user.id), eq(bookings.renterId, user.id)))).for("update")
    if (active?.status !== statuses[purpose]) throw new BookingError(409, "The booking stage changed. Refresh and try again.")
    const [entry] = await tx.insert(rentalEvidence).values({ bookingId, actorId: user.id, encoded, purpose })
      .onConflictDoNothing().returning({ id: rentalEvidence.id })
    if (!entry) throw new BookingError(409, "You already attached a photo for this stage.")
    return entry
  })
}

export async function readRentalEvidence(id: string, fileId: string) {
  const user = await requireUser()
  const [entry] = await db.select({ encoded: rentalEvidence.encoded, renter: bookings.renterId, owner: bookings.ownerId })
    .from(rentalEvidence).innerJoin(bookings, eq(bookings.id, rentalEvidence.bookingId))
    .where(and(eq(bookings.id, z.uuid().parse(id)), eq(rentalEvidence.id, z.uuid().parse(fileId))))
  if (!entry) throw new BookingError(404, "Photo unavailable.")
  if (entry.renter !== user.id && entry.owner !== user.id) {
    const [open] = await db.select({ id: disputes.id }).from(disputes)
      .where(and(eq(disputes.bookingId, id), eq(disputes.status, "OPEN"))).limit(1)
    if (!open || !await isAdministrator(user.id)) throw new BookingError(404, "Photo unavailable.")
  }
  return Buffer.from(entry.encoded, "base64")
}

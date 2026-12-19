import { BookingError, getPrivateBooking } from "@/lib/marketplace/bookings"
import { bookingResponse } from "@/lib/marketplace/http"
import { addRentalEvidence } from "@/lib/marketplace/rental-evidence"

export function POST(request: Request, context: RouteContext<"/api/bookings/[id]/evidence">) {
  return bookingResponse(request, async () => {
    const { id } = await context.params
    await getPrivateBooking(id)
    const length = Number(request.headers.get("content-length"))
    if (!Number.isSafeInteger(length) || length < 1 || length > 2_100_000) throw new BookingError(409, "Choose a photo up to 2 MB.")
    return addRentalEvidence(id, await request.formData())
  }, 201)
}

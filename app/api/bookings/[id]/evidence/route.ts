import { BookingError, getPrivateBooking } from "@/lib/marketplace/bookings"
import { readUploadForm } from "@/lib/marketplace/upload-body"
import { bookingResponse } from "@/lib/marketplace/http"
import { addRentalEvidence } from "@/lib/marketplace/rental-evidence"

export function POST(request: Request, context: RouteContext<"/api/bookings/[id]/evidence">) {
  return bookingResponse(request, async () => {
    const { id } = await context.params
    await getPrivateBooking(id)
    const form = await readUploadForm(request, 2_100_000)
    if (!form) throw new BookingError(409, "Choose a photo up to 2 MB.")
    return addRentalEvidence(id, form)
  }, 201)
}

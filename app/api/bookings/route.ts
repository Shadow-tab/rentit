import { requestBooking } from "@/lib/marketplace/bookings"
import { bookingResponse } from "@/lib/marketplace/http"

export function POST(request: Request) {
  return bookingResponse(request, async () => requestBooking(await request.json()), 201)
}

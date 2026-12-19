import { quoteBooking } from "@/lib/marketplace/bookings"
import { bookingResponse } from "@/lib/marketplace/http"
export function POST(request: Request) {
  return bookingResponse(request, async () => quoteBooking(await request.json()))
}

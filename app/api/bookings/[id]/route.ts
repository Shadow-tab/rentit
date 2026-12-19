import { getPrivateBooking, transitionBooking } from "@/lib/marketplace/bookings"
import { bookingResponse } from "@/lib/marketplace/http"

export function GET(request: Request, context: RouteContext<"/api/bookings/[id]">) {
  return bookingResponse(request, async () => getPrivateBooking((await context.params).id))
}

export function PATCH(request: Request, context: RouteContext<"/api/bookings/[id]">) {
  return bookingResponse(request, async () => transitionBooking((await context.params).id, await request.json()))
}

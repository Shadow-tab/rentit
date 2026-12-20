import { addDisputeStatement } from "@/lib/marketplace/bookings"
import { bookingResponse } from "@/lib/marketplace/http"

export function POST(request: Request, context: RouteContext<"/api/bookings/[id]/statement">) {
  return bookingResponse(request, async () => addDisputeStatement((await context.params).id, await request.json()), 201)
}

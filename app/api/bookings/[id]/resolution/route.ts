import { resolveDispute } from "@/lib/marketplace/bookings"
import { bookingResponse } from "@/lib/marketplace/http"

export function POST(request: Request, context: RouteContext<"/api/bookings/[id]/resolution">) {
  return bookingResponse(request, async () => resolveDispute((await context.params).id, await request.json()))
}

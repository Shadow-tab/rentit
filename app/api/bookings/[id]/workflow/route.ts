import { bookingWorkflow } from "@/lib/marketplace/bookings"
import { bookingResponse } from "@/lib/marketplace/http"
export function POST(request: Request, context: RouteContext<"/api/bookings/[id]/workflow">) {
  return bookingResponse(request, async () => bookingWorkflow((await context.params).id, await request.json()))
}

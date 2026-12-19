import { verifySyntheticIdentity } from "@/lib/marketplace/bookings"
import { bookingResponse } from "@/lib/marketplace/http"
export function POST(request: Request) {
  return bookingResponse(request, async () => verifySyntheticIdentity(await request.json()))
}

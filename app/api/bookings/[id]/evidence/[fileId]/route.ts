import { AccessError } from "@/lib/auth/access"
import { BookingError } from "@/lib/marketplace/bookings"
import { readRentalEvidence } from "@/lib/marketplace/rental-evidence"

export async function GET(_request: Request, context: RouteContext<"/api/bookings/[id]/evidence/[fileId]">) {
  const { id, fileId } = await context.params
  try {
    return new Response(new Uint8Array(await readRentalEvidence(id, fileId)), {
      headers: { "Content-Type": "image/webp", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
    })
  } catch (error) {
    return new Response(null, { status: error instanceof BookingError || error instanceof AccessError ? error.status : 404 })
  }
}

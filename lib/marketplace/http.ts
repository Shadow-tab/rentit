import "server-only"

import { ZodError } from "zod"
import { AccessError } from "@/lib/auth/access"
import { BookingError } from "./bookings"

export function isMarketplaceOrigin(request: Request) {
  return request.headers.get("origin") === new URL(process.env.BETTER_AUTH_URL!).origin
}

export async function bookingResponse(
  request: Request,
  action: () => Promise<unknown>,
  successStatus = 200,
) {
  if (request.method !== "GET" && !isMarketplaceOrigin(request)) {
    return Response.json({ error: "Access denied." }, { status: 403 })
  }

  try {
    return Response.json(await action(), {
      status: successStatus,
      headers: { "Cache-Control": "no-store" },
    })
  } catch (error) {
    if (error instanceof AccessError || error instanceof BookingError) {
      return Response.json({ error: error.message }, { status: error.status })
    }
    if (error instanceof ZodError || error instanceof SyntaxError) {
      return Response.json({ error: "Invalid booking data." }, { status: 400 })
    }
    const pgError = error instanceof Error ? (error.cause ?? error) as { code?: string } : null
    if (pgError?.code === "23P01") {
      return Response.json({ error: "The listing is already reserved for these dates." }, { status: 409 })
    }
    if (pgError?.code === "23514") {
      return Response.json({ error: "The booking no longer meets the listing requirements." }, { status: 409 })
    }
    return Response.json({ error: "Booking operation failed." }, { status: 500 })
  }
}

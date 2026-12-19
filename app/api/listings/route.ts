import { ZodError } from "zod"
import { AccessError } from "@/lib/auth/access"
import { isMarketplaceOrigin } from "@/lib/marketplace/http"
import { ListingUnavailable, publishListing } from "@/lib/marketplace/manage-listings"

export async function POST(request: Request) {
  if (!isMarketplaceOrigin(request)) return Response.json({ error: "Access denied." }, { status: 403 })
  try {
    return Response.json(await publishListing(await request.json()), { status: 201 })
  } catch (error) {
    if (error instanceof AccessError) return Response.json({ error: error.message }, { status: error.status })
    if (error instanceof ZodError || error instanceof SyntaxError) {
      return Response.json({ error: "Check the item details, price and optional HTTPS photo link." }, { status: 400 })
    }
    if (error instanceof ListingUnavailable) return Response.json({ error: "Choose an available category and neighborhood." }, { status: 400 })
    return Response.json({ error: "Couldn’t publish the listing. Try again." }, { status: 500 })
  }
}

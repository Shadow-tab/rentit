import { ZodError } from "zod"
import { AccessError } from "@/lib/auth/access"
import { isMarketplaceOrigin } from "@/lib/marketplace/http"
import { ListingUnavailable, reportListing } from "@/lib/marketplace/manage-listings"

export async function POST(request: Request, context: RouteContext<"/api/listings/[id]/report">) {
  try {
    if (!isMarketplaceOrigin(request)) throw new AccessError(403)
    return Response.json(await reportListing((await context.params).id, await request.json()), { status: 201 })
  } catch (error) {
    const status = error instanceof AccessError ? error.status : error instanceof ListingUnavailable ? 404 :
      error instanceof SyntaxError || error instanceof ZodError ? 400 : 500
    return Response.json({ error: "Couldn’t record this listing report." }, { status })
  }
}

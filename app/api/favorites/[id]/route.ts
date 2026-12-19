import { ZodError } from "zod"
import { AccessError } from "@/lib/auth/access"
import { isMarketplaceOrigin } from "@/lib/marketplace/http"
import { ListingUnavailable, setFavorite } from "@/lib/marketplace/manage-listings"

async function favorite(request: Request, context: RouteContext<"/api/favorites/[id]">) {
  if (!isMarketplaceOrigin(request)) return new Response(null, { status: 403 })
  try {
    await setFavorite((await context.params).id, request.method === "PUT")
    return new Response(null, { status: 204 })
  } catch (error) {
    const status = error instanceof AccessError ? error.status :
      error instanceof ZodError ? 400 : error instanceof ListingUnavailable ? 404 : 500
    return new Response(null, { status })
  }
}

export const PUT = favorite
export const DELETE = favorite

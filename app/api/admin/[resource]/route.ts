import { ZodError } from "zod"
import { AccessError, requireAdministrator } from "@/lib/auth/access"
import { administer, adminDisputes, adminInventory, adminOverview, adminUsers, ModerationError } from "@/lib/admin/data"
import { isMarketplaceOrigin } from "@/lib/marketplace/http"

const noStore = { "Cache-Control": "private, no-store" }

async function respond(run: () => Promise<unknown>) {
  try {
    return Response.json(await run(), { headers: noStore })
  } catch (error) {
    if (error instanceof AccessError || error instanceof ModerationError) {
      return Response.json({ error: error.message }, { status: error.status, headers: noStore })
    }
    const invalid = error instanceof ZodError || error instanceof SyntaxError
    return Response.json({ error: invalid ? "Check the administrative action and reason." : "Administrative operation failed." },
      { status: invalid ? 400 : 500, headers: noStore })
  }
}

export function GET(request: Request, context: RouteContext<"/api/admin/[resource]">) {
  return respond(async () => {
    await requireAdministrator()
    const { resource } = await context.params
    const input = Object.fromEntries(new URL(request.url).searchParams)
    if (resource === "disputes") return adminDisputes()
    if (resource === "overview") return adminOverview()
    if (resource === "users") return adminUsers(input)
    if (resource === "listings") return adminInventory(input)
    throw new ModerationError(404, "Resource unavailable.")
  })
}

export function POST(request: Request, context: RouteContext<"/api/admin/[resource]">) {
  return respond(async () => {
    if (!isMarketplaceOrigin(request)) throw new AccessError(403)
    await requireAdministrator()
    const { resource } = await context.params
    if (resource === "users" || resource === "listings" || resource === "reports") return administer(resource, await request.json())
    throw new ModerationError(404, "Resource unavailable.")
  })
}

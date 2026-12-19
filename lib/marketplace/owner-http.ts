import "server-only"
import { ZodError } from "zod"
import { AccessError } from "@/lib/auth/access"
import { isMarketplaceOrigin } from "./http"
import { OwnerError } from "./owner"

export async function ownerResponse(request: Request, run: () => Promise<unknown>, status = 200) {
  if (!isMarketplaceOrigin(request)) return Response.json({ error: "Access denied." }, { status: 403 })
  try {
    return Response.json(await run(), { status, headers: { "Cache-Control": "no-store" } })
  } catch (error) {
    if (error instanceof OwnerError || error instanceof AccessError) return Response.json({ error: error.message }, { status: error.status })
    if (error instanceof ZodError) {
      const field = error.issues[0]?.path[0]
      return Response.json({ error: field ? `Check the ${String(field).replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase()} field.` : "Check the submitted listing details." }, { status: 400 })
    }
    if (error instanceof SyntaxError) return Response.json({ error: "Invalid request." }, { status: 400 })
    return Response.json({ error: "Couldn’t save your changes. Try again." }, { status: 500 })
  }
}

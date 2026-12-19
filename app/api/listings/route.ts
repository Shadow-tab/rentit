import { z } from "zod"
import { saveDraft, saveListing } from "@/lib/marketplace/owner"
import { ownerResponse } from "@/lib/marketplace/owner-http"

export function POST(request: Request) {
  return ownerResponse(request, async () => {
    const { intent, data } = z.strictObject({ intent: z.enum(["draft", "publish"]), data: z.unknown() }).parse(await request.json())
    return intent === "draft" ? saveDraft(data) : saveListing(data)
  }, 201)
}

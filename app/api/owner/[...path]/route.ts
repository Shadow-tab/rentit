import { z } from "zod"
import { attachUploadedImage, authorizeListingImage, changeAvailability, OwnerError, removeListingImage, saveBusiness, saveDraft, saveListing, setListingState } from "@/lib/marketplace/owner"
import { ownerResponse } from "@/lib/marketplace/owner-http"
import { discardPendingListingPhoto, isListingStorageConfigured, storeListingPhoto } from "@/lib/marketplace/listing-storage"

export const runtime = "nodejs"

export function POST(request: Request, context: RouteContext<"/api/owner/[...path]">) {
  return ownerResponse(request, async () => {
    const [resource, id, action, extra] = (await context.params).path
    if (resource === "business" && !action && !extra) return saveBusiness(await request.json(), id)
    if (!id || !action || extra) throw new OwnerError(404, "Action unavailable.")
    if (resource === "draft" && action === "save") return saveDraft(await request.json(), id)
    if (resource === "draft" && action === "publish") return saveListing(await request.json(), { id, draft: true })
    if (resource !== "listing") throw new OwnerError(404, "Action unavailable.")
    if (action === "save") return saveListing(await request.json(), { id, draft: false })
    if (action === "state") return setListingState(id, await request.json())
    if (action === "availability") return changeAvailability(id, await request.json())
    if (action === "remove-image") return removeListingImage(id,
      z.strictObject({ imageId: z.uuid() }).parse(await request.json()).imageId)
    if (action === "upload") {
      await authorizeListingImage(id)
      if (!isListingStorageConfigured()) throw new OwnerError(503, "Uploads are unavailable. Select a demonstration photo instead.")
      const size = Number(request.headers.get("content-length"))
      if (!Number.isSafeInteger(size) || size <= 0 || size > 4_100_000) throw new OwnerError(400, "Choose an image up to 4 MB.")
      const photo = (await request.formData()).get("photo")
      if (!(photo instanceof File)) throw new OwnerError(400, "Choose an image file.")
      const url = await storeListingPhoto(photo)
      try {
        return await attachUploadedImage(id, url)
      } catch (error) {
        await discardPendingListingPhoto(url).catch(() => {})
        throw error
      }
    }
    throw new OwnerError(404, "Action unavailable.")
  })
}

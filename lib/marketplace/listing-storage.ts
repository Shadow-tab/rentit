import "server-only"

import { del, put } from "@vercel/blob"
import sharp from "sharp"
import { OwnerError } from "./owner"

const limit = 4_000_000
const formats = new Set(["jpeg", "png", "webp"])

export function isListingStorageConfigured() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN)
}

export async function storeListingPhoto(file: File) {
  if (!isListingStorageConfigured()) throw new OwnerError(503, "Uploads are unavailable. Select a demonstration photo instead.")
  if (file.size < 1 || file.size > limit) throw new OwnerError(400, "Choose a JPEG, PNG or WebP image up to 4 MB.")

  let bytes: Buffer
  try {
    const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 16_000_000, failOn: "warning" })
    const meta = await image.metadata()
    if (!meta.format || !formats.has(meta.format) || !meta.width || !meta.height ||
      meta.width > 4096 || meta.height > 4096 || (meta.pages ?? 1) > 1) throw new Error()
    bytes = await image.rotate().resize({ width: 1800, height: 1800, fit: "inside", withoutEnlargement: true }).webp().toBuffer()
  } catch {
    throw new OwnerError(400, "Choose a valid still JPEG, PNG or WebP no larger than 4096 pixels on either side.")
  }
  return (await put(`listing-photos/${crypto.randomUUID()}.webp`, bytes, { access: "public", contentType: "image/webp" })).url
}

export async function discardPendingListingPhoto(url: string) {
  await del(url)
}

import { z } from "zod"

export const demoPhotos = ["camera", "generator", "drill", "speakers", "catering", "projector", "cleaner", "chairs", "tent"] as const
export const businessCategories = ["Equipment rental", "Photography and media", "Events and catering", "Tools and power", "Other"] as const
const id = z.uuid()
const minor = z.number().int().min(1).max(2147483647)
const fields = z.strictObject({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(10).max(2000),
  publicOwnerName: z.string().trim().min(1).max(80),
  condition: z.enum(["Like new", "Good", "Fair"]),
  categoryId: id,
  cityId: id,
  neighborhoodId: id,
  businessId: id.optional(),
  dailyRateMinor: minor,
  depositMinor: minor,
  accessories: z.string().trim().max(1000),
  fulfillment: z.enum(["PICKUP", "DELIVERY", "BOTH"]),
  rentalRules: z.string().trim().max(1500),
  blockedFrom: z.iso.date().optional(),
  blockedUntil: z.iso.date().optional(),
  demoPhotos: z.array(z.enum(demoPhotos)).max(5).refine((items) => new Set(items).size === items.length).optional(),
})
export const listingFields = fields.refine(({ blockedFrom, blockedUntil }) =>
  (!blockedFrom && !blockedUntil) || Boolean(blockedFrom && blockedUntil && blockedFrom < blockedUntil),
  { path: ["blockedUntil"], message: "Enter both dates with the end after the start." })

export const draftFields = fields.partial().extend({
  title: z.string().trim().max(160).optional(),
  description: z.string().trim().max(2000).optional(),
  publicOwnerName: z.string().trim().max(80).optional(),
})
export const businessFields = z.strictObject({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().min(10).max(1000),
  category: z.enum(businessCategories),
  cityId: id,
  neighborhoodId: id,
})
export type ListingFields = z.infer<typeof listingFields>
export type DraftFields = z.infer<typeof draftFields>

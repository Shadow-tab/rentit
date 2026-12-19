import { z } from "zod"

export type Query = Record<string, string | string[] | undefined>
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80)
const price = z.string().regex(/^\d{1,8}(\.\d{1,2})?$/)
  .transform((value) => Math.round(Number(value) * 100))
  .pipe(z.number().int().max(2147483647))

export const filtersSchema = z.object({
  q: z.string().trim().max(100).catch(""),
  city: slug.optional().catch(undefined),
  area: slug.optional().catch(undefined),
  category: slug.optional().catch(undefined),
  min: price.optional().catch(undefined),
  max: price.optional().catch(undefined),
  sort: z.enum(["newest", "price-asc", "price-desc"]).catch("newest"),
  page: z.coerce.number().int().min(1).max(100).catch(1),
})

export function readFilters(query: Query) {
  const filters = filtersSchema.parse(query)
  const invalidPrice = ["min", "max"].some((key) => query[key] && !price.safeParse(query[key]).success)
  return {
    ...filters,
    invalidPrice: Boolean(invalidPrice || (filters.min !== undefined && filters.max !== undefined && filters.min > filters.max)),
  }
}

export function marketplaceHref(query: Query, overrides: Record<string, string> = {}, path = "/explore") {
  const params = new URLSearchParams()
  for (const key of ["q", "city", "area", "category", "min", "max", "sort", "page"]) {
    const value = overrides[key] ?? query[key]
    if (typeof value === "string" && value) params.set(key, value)
  }
  return params.size ? `${path}?${params}` : path
}

import "server-only"

import { and, asc, desc, eq, gt, isNull, gte, lte, or, sql, type SQL } from "drizzle-orm"
import { db } from "@/lib/db"
import { bookings, businesses, categories, cities, listingBlocks, listingImages, listings, neighborhoods } from "@/lib/db/schema"
import { publiclyUnrestricted } from "./restrictions"
import { readFilters } from "./filters"

const pageSize = 12
const projection = {
  id: listings.id,
  title: listings.title,
  description: listings.description,
  condition: listings.condition,
  accessories: listings.accessories,
  fulfillment: listings.fulfillment,
  rentalRules: listings.rentalRules,
  published: listings.published,
  dailyRateMinor: listings.dailyRateMinor,
  depositMinor: listings.depositMinor,
  demonstration: listings.demonstration,
  city: cities.name,
  neighborhood: neighborhoods.name,
  category: categories.name,
  categorySlug: categories.slug,
  bookingEnabled: categories.bookingEnabled,
  cover: sql<string | null>`(select url from listing_images where listing_id = ${listings.id} order by position limit 1)`,
}

function publicCatalog(viewerId?: string) {
  return db.select({
    ...projection,
    saved: viewerId ? sql<boolean>`exists(select 1 from favorites where user_id = ${viewerId} and listing_id = ${listings.id})` : sql<boolean>`false`,
  }).from(listings)
    .innerJoin(categories, eq(categories.id, listings.categoryId))
    .innerJoin(neighborhoods, eq(neighborhoods.id, listings.neighborhoodId))
    .innerJoin(cities, eq(cities.id, neighborhoods.cityId))
}

export type PublicListing = Awaited<ReturnType<typeof listPublicListings>>["items"][number]

export async function listPublicListings(
  filters: ReturnType<typeof readFilters>,
  options: { viewerId?: string; savedOnly?: boolean; limit?: number } = {},
) {
  const { q, city, area, category, min, max, page, sort } = filters
  const { viewerId, savedOnly, limit = pageSize } = options
  const clauses: (SQL | undefined)[] = [
    eq(listings.published, true), isNull(listings.moderatedAt), publiclyUnrestricted(),
    city ? eq(cities.slug, city) : undefined,
    area ? eq(neighborhoods.slug, area) : undefined,
    category ? eq(categories.slug, category) : undefined,
    min !== undefined ? gte(listings.dailyRateMinor, min) : undefined,
    max !== undefined ? lte(listings.dailyRateMinor, max) : undefined,
    savedOnly ? sql`exists(select 1 from favorites where user_id = ${viewerId} and listing_id = ${listings.id})` : undefined,
  ]
  if (q) {
    const pattern = `%${q.replace(/[\\%_]/g, "\\$&")}%`
    clauses.push(or(sql`${listings.title} ilike ${pattern}`, sql`${listings.description} ilike ${pattern}`))
  }
  const order = sort === "price-asc" ? asc(listings.dailyRateMinor) :
    sort === "price-desc" ? desc(listings.dailyRateMinor) : desc(listings.createdAt)
  const rows = await publicCatalog(viewerId).where(and(...clauses))
    .orderBy(order, asc(listings.id)).limit(limit + 1).offset((page - 1) * limit)
  return { items: rows.slice(0, limit), hasNext: rows.length > limit && page < 100 }
}

export async function getCatalogOptions() {
  const [places, groups] = await Promise.all([
    db.select({ id: neighborhoods.id, cityId: cities.id, slug: neighborhoods.slug, name: neighborhoods.name, city: cities.name, citySlug: cities.slug })
      .from(neighborhoods).innerJoin(cities, eq(cities.id, neighborhoods.cityId))
      .orderBy(asc(cities.name), asc(neighborhoods.name)).limit(250),
    db.select({ id: categories.id, slug: categories.slug, name: categories.name, enabled: categories.bookingEnabled })
      .from(categories).orderBy(asc(categories.name)).limit(100),
  ])
  return { places, groups }
}

export type CatalogOptions = Awaited<ReturnType<typeof getCatalogOptions>>

export async function getPublicListing(id: string, viewerId?: string, preview = false) {
  const [item] = await publicCatalog(viewerId)
    .where(and(eq(listings.id, id), preview && viewerId ? eq(listings.ownerId, viewerId) : and(eq(listings.published, true), isNull(listings.moderatedAt), publiclyUnrestricted()))).limit(1)
  if (!item) return null

  const [photos, blocked, owners, ownerBlocks] = await Promise.all([
    db.select({ url: listingImages.url, alt: listingImages.alt }).from(listingImages)
      .where(eq(listingImages.listingId, id)).orderBy(asc(listingImages.position)).limit(12),
    db.select({ start: bookings.startDate, end: bookings.endDate }).from(bookings)
      .where(and(eq(bookings.listingId, id), sql`${bookings.endDate} > current_date`,
        sql`${bookings.status} IN ('ACCEPTED', 'DEPOSIT_RECORDED', 'PICKED_UP', 'RETURNED', 'DISPUTED')`))
      .orderBy(asc(bookings.startDate)).limit(30),
    db.select({
      display: sql<string>`coalesce(${businesses.name}, ${listings.publicOwnerName}, 'Individual owner')`,
      slug: businesses.slug,
      business: sql<boolean>`${businesses.id} is not null`,
      owned: viewerId ? sql<boolean>`${listings.ownerId} = ${viewerId}` : sql<boolean>`false`,
    }).from(listings).leftJoin(businesses, eq(listings.businessId, businesses.id))
      .where(eq(listings.id, id)).limit(1),
    db.select({ start: listingBlocks.startDate, end: listingBlocks.endDate }).from(listingBlocks)
      .where(and(eq(listingBlocks.listingId, id), gt(listingBlocks.endDate, sql`current_date`)))
      .orderBy(asc(listingBlocks.startDate)).limit(50),
  ])
  return { ...item, photos, blocked: [...blocked, ...ownerBlocks].sort((a, b) => a.start.localeCompare(b.start)), owner: owners[0] }
}

export async function getStorefront(slug: string, viewerId?: string) {
  const [profile] = await db.select({ id: businesses.id, name: businesses.name,
    description: businesses.description, category: businesses.category,
    neighborhood: neighborhoods.name, city: cities.name,
  }).from(businesses).leftJoin(neighborhoods, eq(neighborhoods.id, businesses.neighborhoodId))
    .leftJoin(cities, eq(cities.id, neighborhoods.cityId)).where(eq(businesses.slug, slug)).limit(1)
  if (!profile) return null
  const items = await publicCatalog(viewerId).where(and(eq(listings.businessId, profile.id), eq(listings.published, true), isNull(listings.moderatedAt), publiclyUnrestricted()))
    .orderBy(desc(listings.createdAt)).limit(48)
  return { profile, items }
}

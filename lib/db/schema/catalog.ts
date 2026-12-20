import { sql } from "drizzle-orm"
import { boolean, check, date, index, integer, jsonb, pgEnum, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core"
import { user } from "./auth"
import { businesses } from "./people"

export const cities = pgTable("cities", {
  id: uuid().primaryKey().defaultRandom(),
  slug: text().notNull().unique(),
  name: text().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

export const neighborhoods = pgTable("neighborhoods", {
  id: uuid().primaryKey().defaultRandom(),
  cityId: uuid("city_id").notNull().references(() => cities.id),
  slug: text().notNull(),
  name: text().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [unique("neighborhood_city_slug_unique").on(t.cityId, t.slug)])

export const categories = pgTable("categories", {
  id: uuid().primaryKey().defaultRandom(),
  slug: text().notNull().unique(),
  name: text().notNull(),
  bookingEnabled: boolean("booking_enabled").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

export const listingState = pgEnum("listing_state", ["PUBLISHED", "PAUSED", "ARCHIVED"])

export const listingDrafts = pgTable("listing_drafts", {
  id: uuid().primaryKey().defaultRandom(),
  ownerId: text("owner_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  data: jsonb().$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("listing_draft_owner_idx").on(t.ownerId)])

export const listings = pgTable("listings", {
  id: uuid().primaryKey().defaultRandom(),
  ownerId: text("owner_id").notNull().references(() => user.id),
  businessId: uuid("business_id").references(() => businesses.id),
  neighborhoodId: uuid("neighborhood_id").notNull().references(() => neighborhoods.id),
  categoryId: uuid("category_id").notNull().references(() => categories.id),
  title: text().notNull(),
  description: text().notNull(),
  condition: text(),
  publicOwnerName: text("public_owner_name"),
  moderatedAt: timestamp("moderated_at", { withTimezone: true }),
  demonstration: boolean().notNull().default(false),
  dailyRateMinor: integer("daily_rate_minor").notNull(),
  depositMinor: integer("deposit_minor").notNull().default(0),
  currency: text().notNull().default("PKR"),
  state: listingState(),
  accessories: text().notNull().default(""),
  fulfillment: text().notNull().default("PICKUP"),
  rentalRules: text("rental_rules").notNull().default(""),
  published: boolean().notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("listings_owner_idx").on(t.ownerId),
  index("listings_business_idx").on(t.businessId),
  index("listings_category_idx").on(t.categoryId),
  index("listings_neighborhood_idx").on(t.neighborhoodId),
  check("listing_state_visible", sql`${t.state} IS NULL OR ${t.published} = (${t.state} = 'PUBLISHED')`),
  check("listing_fulfillment_valid", sql`${t.fulfillment} IN ('PICKUP', 'DELIVERY', 'BOTH')`),
  check("listing_amounts_valid", sql`${t.dailyRateMinor} > 0 AND ${t.depositMinor} >= 0 AND ${t.currency} = 'PKR'`),
  check("listing_condition_valid", sql`${t.condition} IN ('Like new', 'Good', 'Fair')`),
  check("listing_public_owner_name_valid", sql`length(trim(${t.publicOwnerName})) BETWEEN 1 AND 80`),
  check("listing_title_valid", sql`length(trim(${t.title})) BETWEEN 1 AND 160`),
])

export const listingImages = pgTable("listing_images", {
  id: uuid().primaryKey().defaultRandom(),
  listingId: uuid("listing_id").notNull().references(() => listings.id, { onDelete: "cascade" }),
  url: text().notNull(),
  alt: text().notNull().default(""),
  position: integer().notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  unique("listing_image_order_unique").on(t.listingId, t.position),
  check("listing_image_valid", sql`${t.position} >= 0 AND ${t.url} LIKE 'https://%'`),
])

export const favorites = pgTable("favorites", {
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  listingId: uuid("listing_id").notNull().references(() => listings.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [unique("favorite_user_listing_unique").on(t.userId, t.listingId), index("favorites_listing_idx").on(t.listingId)])

export const listingBlocks = pgTable("listing_blocks", {
  id: uuid().primaryKey().defaultRandom(),
  listingId: uuid("listing_id").notNull().references(() => listings.id, { onDelete: "cascade" }),
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
}, (t) => [
  index("listing_blocks_listing_idx").on(t.listingId, t.startDate),
  check("listing_blocks_dates", sql`isfinite(${t.startDate}) AND isfinite(${t.endDate}) AND ${t.endDate} > ${t.startDate}`),
])

export const listingReports = pgTable("listing_reports", {
  id: uuid().primaryKey().defaultRandom(),
  listingId: uuid("listing_id").notNull().references(() => listings.id, { onDelete: "cascade" }),
  reporterId: text("reporter_id").notNull().references(() => user.id),
  reason: text().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
}, (t) => [
  unique("listing_report_once").on(t.listingId, t.reporterId),
  check("listing_report_reason_valid", sql`length(trim(${t.reason})) BETWEEN 5 AND 1000`),
])

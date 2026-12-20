import { index, pgEnum, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core"
import { neighborhoods } from "./catalog"
import { user } from "./auth"

export const ownerType = pgEnum("owner_type", ["INDIVIDUAL", "BUSINESS"])

export const profiles = pgTable("profiles", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  restrictedAt: timestamp("restricted_at", { withTimezone: true }),
  ownerType: ownerType("owner_type").notNull().default("INDIVIDUAL"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

// Membership is provisioned through restricted database access.
export const administrators = pgTable("administrators", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

export const businesses = pgTable("businesses", {
  id: uuid().primaryKey().defaultRandom(),
  ownerId: text("owner_id").notNull().references(() => user.id),
  name: text().notNull(),
  slug: text().notNull().unique(),
  description: text().notNull().default(""),
  category: text().notNull().default("Equipment rental"),
  neighborhoodId: uuid("neighborhood_id").references(() => neighborhoods.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("business_owner_idx").on(t.ownerId), unique("business_id_owner_unique").on(t.id, t.ownerId)])

import { sql } from "drizzle-orm"
import { check, date, index, integer, pgEnum, pgTable, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core"
import { user } from "./auth"
import { listings } from "./catalog"

export const bookingStatus = pgEnum("booking_status", [
  "REQUESTED", "ACCEPTED", "DEPOSIT_RECORDED", "PICKED_UP", "RETURNED",
  "COMPLETED", "CANCELLED", "REJECTED", "DISPUTED",
])
export const depositMethod = pgEnum("deposit_method", ["SIMULATED", "DIRECT_ARRANGEMENT"])
export const handoverKind = pgEnum("handover_kind", ["PICKUP", "RETURN"])
export const disputeStatus = pgEnum("dispute_status", ["OPEN", "RESOLVED"])

export const bookings = pgTable("bookings", {
  id: uuid().primaryKey().defaultRandom(),
  listingId: uuid("listing_id").notNull().references(() => listings.id),
  renterId: text("renter_id").notNull().references(() => user.id),
  ownerId: text("owner_id").notNull().references(() => user.id),
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
  status: bookingStatus().notNull().default("REQUESTED"),
  dailyRateMinor: integer("daily_rate_minor").notNull(),
  depositMinor: integer("deposit_minor").notNull(),
  currency: text().notNull().default("PKR"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("booking_listing_idx").on(t.listingId),
  index("booking_renter_idx").on(t.renterId),
  index("booking_owner_idx").on(t.ownerId),
  check("booking_dates_valid", sql`isfinite(${t.startDate}) AND isfinite(${t.endDate}) AND ${t.endDate} > ${t.startDate}`),
  check("booking_amounts_valid", sql`${t.dailyRateMinor} > 0 AND ${t.depositMinor} >= 0 AND ${t.currency} = 'PKR'`),
  check("booking_parties_distinct", sql`${t.ownerId} <> ${t.renterId}`),
])

export const bookingEvents = pgTable("booking_events", {
  id: uuid().primaryKey().defaultRandom(),
  bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
  actorId: text("actor_id").notNull().references(() => user.id),
  status: bookingStatus().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("booking_event_booking_idx").on(t.bookingId, t.createdAt)])

export const depositRecords = pgTable("deposit_records", {
  id: uuid().primaryKey().defaultRandom(),
  bookingId: uuid("booking_id").notNull().unique().references(() => bookings.id, { onDelete: "cascade" }),
  recordedBy: text("recorded_by").notNull().references(() => user.id),
  method: depositMethod().notNull(),
  amountMinor: integer("amount_minor").notNull(),
  currency: text().notNull().default("PKR"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [check("deposit_amount_valid", sql`${t.amountMinor} >= 0 AND ${t.currency} = 'PKR'`)])

export const handovers = pgTable("handovers", {
  id: uuid().primaryKey().defaultRandom(),
  bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
  recordedBy: text("recorded_by").notNull().references(() => user.id),
  kind: handoverKind().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [unique("handover_booking_kind_unique").on(t.bookingId, t.kind)])

export const disputes = pgTable("disputes", {
  id: uuid().primaryKey().defaultRandom(),
  bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
  openedBy: text("opened_by").notNull().references(() => user.id),
  reason: text().notNull(),
  category: text(),
  priorStatus: bookingStatus("prior_status"),
  resolutionReason: text("resolution_reason"),
  status: disputeStatus().notNull().default("OPEN"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
}, (t) => [
  uniqueIndex("disputes_one_open").on(t.bookingId).where(sql`${t.status} = 'OPEN'`),
  check("dispute_reason_valid", sql`length(trim(${t.reason})) BETWEEN 1 AND 2000`),
  check("dispute_resolution_valid", sql`(${t.status} = 'RESOLVED') = (${t.resolvedAt} IS NOT NULL)`),
])

export const reviews = pgTable("reviews", {
  id: uuid().primaryKey().defaultRandom(),
  bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
  authorId: text("author_id").notNull().references(() => user.id),
  rating: integer().notNull(),
  comment: text().notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  unique("review_booking_author_unique").on(t.bookingId, t.authorId),
  check("review_rating_valid", sql`${t.rating} BETWEEN 1 AND 5 AND length(${t.comment}) <= 2000`),
])

export const auditLogs = pgTable("audit_logs", {
  id: uuid().primaryKey().defaultRandom(),
  actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
  action: text().notNull(),
  reason: text(),
  subjectUserId: text("subject_user_id").references(() => user.id, { onDelete: "set null" }),
  entityId: uuid("entity_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("audit_entity_idx").on(t.entityId, t.createdAt)])

export const rentalTerms = pgTable("rental_terms", {
  bookingId: uuid("booking_id").primaryKey().references(() => bookings.id, { onDelete: "cascade" }),
  method: depositMethod().notNull(),
  feeBps: integer("fee_bps").notNull(),
}, (t) => [check("rental_terms_fee_valid", sql`${t.feeBps} BETWEEN 0 AND 10000 AND (${t.method} <> 'DIRECT_ARRANGEMENT' OR ${t.feeBps} = 0)`)])

export const demoVerifications = pgTable("demo_verifications", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  verifiedAt: timestamp("verified_at", { withTimezone: true }).notNull().defaultNow(),
})

export const rentalActions = pgTable("rental_actions", {
  bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
  actorId: text("actor_id").notNull().references(() => user.id),
  kind: text().notNull(),
  checklist: text(),
  damage: text(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  unique("rental_action_unique").on(t.bookingId, t.actorId, t.kind),
  check("rental_action_kind_valid", sql`${t.kind} IN ('DEPOSIT_COMMITTED','DEPOSIT_ACK','DEPOSIT_RECEIVED','PICKUP_ACK','RETURN_ACK','RELEASE_ACK','DEPOSIT_RELEASED','DEPOSIT_ADMIN_DECISION')`),
])

export const rentalEvidence = pgTable("rental_evidence", {
  id: uuid().primaryKey().defaultRandom(),
  bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
  actorId: text("actor_id").notNull().references(() => user.id),
  purpose: text().notNull(),
  encoded: text().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  unique("rental_evidence_actor_stage").on(t.bookingId, t.actorId, t.purpose),
  check("rental_evidence_valid", sql`${t.purpose} IN ('PICKUP','RETURN','DISPUTE') AND length(${t.encoded}) <= 800000`),
])

export const disputeStatements = pgTable("dispute_statements", {
  id: uuid().primaryKey().defaultRandom(),
  disputeId: uuid("dispute_id").notNull().references(() => disputes.id, { onDelete: "cascade" }),
  actorId: text("actor_id").notNull().references(() => user.id),
  statement: text().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  unique("dispute_statement_once").on(t.disputeId, t.actorId),
  check("dispute_statement_length", sql`length(trim(${t.statement})) BETWEEN 5 AND 2000`),
])

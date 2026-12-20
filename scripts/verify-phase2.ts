import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { randomBytes, randomUUID } from "node:crypto"
import { and, eq, inArray, sql } from "drizzle-orm"
import {
  administrators, auditLogs, bookings, categories, depositRecords, listingReports, listings, neighborhoods, profiles, rentalActions, session, user,
} from "../lib/db/schema"
import snapshot from "../drizzle/meta/0006_snapshot.json"
import journal from "../drizzle/meta/_journal.json"
import { openDevelopmentDatabase } from "./database"

function sessionCookie(response: Response) {
  const cookie = response.headers.getSetCookie().find((value) => value.startsWith("better-auth.session_token="))
  assert(cookie && cookie.includes("HttpOnly") && cookie.includes("SameSite=Lax"), "Session cookie attributes")
  return cookie.split(";", 1)[0]
}

async function main() {
  const { db, pool } = openDevelopmentDatabase()
  let stage = "verify development configuration"
  const prefix = `phase2-${randomUUID()}`
  const listingId = randomUUID()
  const disabledListings = [
    { slug: "motorcycles", id: randomUUID() },
    { slug: "cars", id: randomUUID() },
  ]
  const fixtureIds = [listingId, ...disabledListings.map(({ id }) => id)]
  const emailFor = (label: string) => `${prefix}-${label}@example.invalid`
  const origin = process.env.BETTER_AUTH_URL
  const password = randomBytes(24).toString("base64url")

  function request(path: string, options: { method?: string; body?: unknown; cookie?: string; requestOrigin?: string } = {}) {
    return fetch(`${origin}${path}`, {
      method: options.method ?? (options.body === undefined ? "GET" : "POST"),
      headers: {
        origin: options.requestOrigin ?? origin!,
        ...(options.body === undefined ? {} : { "content-type": "application/json" }),
        ...(options.cookie ? { cookie: options.cookie } : {}),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      redirect: "manual",
      signal: AbortSignal.timeout(30000),
    })
  }

  async function register(label: string, extra = {}) {
    const email = emailFor(label)
    const response = await request("/api/auth/sign-up/email", {
      body: { name: "Temporary Rent!t test", email, password, ...extra },
    })
    assert.equal(response.status, 200)
    const result = await response.json()
    assert.equal(result.user.emailVerified, false)
    return { id: String(result.user.id), email, cookie: sessionCookie(response) }
  }

  try {
    assert(origin && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname))
    stage = "migration inventory"
    const inventory = await db.execute(sql`
      SELECT 'table' AS kind, tablename AS name FROM pg_tables WHERE schemaname = 'public'
      UNION ALL SELECT 'constraint', conname FROM pg_constraint
        WHERE connamespace = 'public'::regnamespace AND convalidated
      UNION ALL SELECT 'index', i.relname FROM pg_index p JOIN pg_class i ON i.oid = p.indexrelid
        WHERE i.relnamespace = 'public'::regnamespace AND p.indisvalid
      UNION ALL SELECT 'trigger', tgname FROM pg_trigger
        WHERE tgrelid IN ('public.auth_user'::regclass, 'public.bookings'::regclass, 'public.booking_events'::regclass, 'public.rental_terms'::regclass, 'public.rental_actions'::regclass)
          AND tgenabled IN ('O', 'A')
      UNION ALL SELECT 'extension', extname FROM pg_extension
      UNION ALL SELECT 'enum', typname FROM pg_type
        WHERE typnamespace = 'public'::regnamespace AND typtype = 'e'
    `)
    const actual = new Set(inventory.rows.map(({ kind, name }) => `${kind}:${name}`))
    const expected = [
      "constraint:bookings_no_overlap", "constraint:listing_business_matches_owner",
      "trigger:auth_user_create_profile", "trigger:bookings_guard", "trigger:bookings_owner_availability", "trigger:bookings_marketplace_access",
      "trigger:booking_events_immutable", "trigger:rental_actions_immutable", "trigger:rental_terms_immutable", "trigger:bookings_workflow_rules", "extension:btree_gist",
      ...Object.values(snapshot.enums).map(({ name }) => `enum:${name}`),
    ]
    for (const table of Object.values(snapshot.tables)) {
      expected.push(`table:${table.name}`)
      if (Object.values(table.columns).some(({ primaryKey }) => primaryKey)) {
        expected.push(`constraint:${table.name}_pkey`)
      }
      for (const group of [table.foreignKeys, table.uniqueConstraints, table.checkConstraints, table.compositePrimaryKeys]) {
        expected.push(...Object.keys(group).map((name) => `constraint:${name}`))
      }
      expected.push(...Object.keys(table.indexes).map((name) => `index:${name}`))
    }
    assert.deepEqual(expected.filter((item) => !actual.has(item)), [])
    const migrationResult = await db.execute(sql`
      SELECT
        (SELECT count(*)::int FROM drizzle.__drizzle_migrations) AS applied,
        (SELECT contype FROM pg_constraint WHERE conrelid = 'public.bookings'::regclass AND conname = 'bookings_no_overlap') AS exclusion,
        (SELECT count(*)::int FROM public.categories WHERE slug IN ('cars', 'motorcycles') AND NOT booking_enabled) AS disabled
    `)
    assert(Number(migrationResult.rows[0].applied) >= journal.entries.length)
    assert.equal(migrationResult.rows[0].exclusion, "x")
    assert.equal(migrationResult.rows[0].disabled, 2)
    console.log(`Verified ${Object.keys(snapshot.tables).length} tables, ${expected.filter((item) => item.startsWith("constraint:")).length} constraints, indexes, migration ledger and booking triggers.`)

    stage = "unauthenticated account and booking access"
    const accountResponse = await request("/account")
    assert.equal(accountResponse.status, 307)
    assert.equal(accountResponse.headers.get("location"), "/sign-in")
    assert.equal((await request(`/api/bookings/${randomUUID()}`)).status, 401)

    stage = "registration and persistent profile"
    const renter = await register("renter", { role: "admin", isAdmin: true })
    const owner = await register("owner")
    const outsider = await register("outsider")
    assert.equal((await db.select().from(profiles).where(eq(profiles.userId, renter.id)))[0]?.ownerType, "INDIVIDUAL")
    assert.equal((await db.select().from(administrators).where(eq(administrators.userId, renter.id))).length, 0)

    stage = "session persistence, login, logout and CSRF"
    assert.equal((await request("/account", { cookie: renter.cookie })).status, 200)
    const sessionResponse = await request("/api/auth/get-session", { cookie: renter.cookie })
    assert.equal((await sessionResponse.json()).user.id, renter.id)
    assert.equal((await db.select({ id: session.id }).from(session).where(eq(session.userId, renter.id))).length, 1)
    for (const endpoint of ["get-access-token", "refresh-token"]) {
      const response = await request(`/api/auth/${endpoint}`, {
        cookie: renter.cookie, body: { providerId: "release-fixture" },
      })
      assert.equal(response.status, 404)
    }
    const login = await request("/api/auth/sign-in/email", { body: { email: renter.email, password, rememberMe: true } })
    assert.equal(login.status, 200)
    const loginCookie = sessionCookie(login)
    assert(login.headers.getSetCookie().some((value) => value.startsWith("better-auth.session_token=") && /Max-Age=/i.test(value)))
    assert.equal((await request("/account", { cookie: loginCookie })).status, 200)
    const forged = await request("/api/auth/sign-out", {
      method: "POST", cookie: loginCookie, requestOrigin: "https://untrusted.example.invalid",
    })
    assert.equal(forged.status, 403)
    assert.equal((await request("/api/auth/sign-out", { method: "POST", cookie: loginCookie })).status, 200)
    assert.equal((await request("/account", { cookie: loginCookie })).status, 307)
    console.log("Registration, login, persistent sessions, logout, account protection and CSRF verified.")

    stage = "development booking fixtures"
    const [standardCategory] = await db.select().from(categories).where(eq(categories.slug, "photography-videography"))
    const disabledCategories = await db.select().from(categories).where(inArray(categories.slug, disabledListings.map(({ slug }) => slug)))
    const [location] = await db.select().from(neighborhoods).where(eq(neighborhoods.slug, "f-7"))
    const fixture = {
      ownerId: owner.id, neighborhoodId: location.id, title: "Temporary test asset",
      description: "Synthetic fixture", dailyRateMinor: 10000, depositMinor: 5000, published: true,
    }
    await db.insert(listings).values([
      { ...fixture, id: listingId, categoryId: standardCategory.id },
      ...disabledListings.map(({ id, slug }) => {
        const category = disabledCategories.find((record) => record.slug === slug)
        assert(category)
        return { ...fixture, id, categoryId: category.id }
      }),
    ])

    stage = "foreign key, date constraint and coming-soon enforcement"
    const rental = { listingId, startDate: "2035-03-01", endDate: "2035-03-04" }
    const validBooking = { ...rental, ownerId: owner.id, renterId: renter.id, dailyRateMinor: 10000, depositMinor: 5000 }
    const hasCode = (expected: string) => (error: unknown) => {
      const cause = (error as Error).cause as { code?: string }
      return cause?.code === expected
    }
    await assert.rejects(db.insert(bookings).values({ ...validBooking, renterId: randomUUID() }), hasCode("23503"))
    await assert.rejects(db.insert(bookings).values({ ...validBooking, endDate: rental.startDate }), hasCode("23514"))
    assert.equal((await request("/api/bookings", {
      body: { ...rental, endDate: rental.startDate }, cookie: renter.cookie,
    })).status, 400)
    for (const { id } of disabledListings) {
      assert.equal((await request("/api/bookings", {
        body: { ...rental, listingId: id }, cookie: renter.cookie,
      })).status, 404)
      await assert.rejects(db.insert(bookings).values({ ...validBooking, listingId: id }), hasCode("23514"))
    }

    async function createBooking(cookie: string, dates = rental) {
      const response = await request("/api/bookings", { body: { ...dates, method: "SIMULATED" }, cookie })
      assert.equal(response.status, 201)
      return String((await response.json()).id)
    }

    function transition(id: string, cookie: string, body: { status: string; method?: string; reason?: string }) {
      return request(`/api/bookings/${id}`, { method: "PATCH", cookie, body })
    }

    stage = "booking isolation and administrator escalation"
    const first = await createBooking(renter.cookie)
    assert.equal((await request(`/api/bookings/${first}`, { cookie: outsider.cookie })).status, 404)
    assert.equal((await transition(first, renter.cookie, { status: "ACCEPTED" })).status, 403)
    assert.equal((await request(`/api/bookings/${first}/resolution`, {
      body: { status: "CANCELLED" }, cookie: renter.cookie,
    })).status, 403)
    console.log("Foreign key, date, booking isolation, disabled categories and role enforcement verified.")

    stage = "concurrent overlap and adjacent intervals"
    const second = await createBooking(outsider.cookie)
    const accepts = await Promise.all([first, second].map((id) => transition(id, owner.cookie, { status: "ACCEPTED" })))
    assert.deepEqual(accepts.map(({ status }) => status).sort(), [200, 409])
    const conflict = accepts.find(({ status }) => status === 409)
    assert.equal((await conflict?.json()).error, "The listing is already reserved for these dates.")
    const accepted = accepts[0].status === 200 ? first : second
    const acceptedRenter = accepted === first ? renter : outsider
    const adjacent = await createBooking(renter.cookie, { ...rental, startDate: rental.endDate, endDate: "2035-03-06" })
    assert.equal((await transition(adjacent, owner.cookie, { status: "ACCEPTED" })).status, 200)
    await assert.rejects(db.update(bookings).set({ dailyRateMinor: 99999 }).where(eq(bookings.id, accepted)), hasCode("23514"))

    stage = "server pricing and duplicate request"
    assert.equal((await request("/api/bookings", { cookie: owner.cookie, body: rental })).status, 403)
    assert.equal((await request("/api/bookings", { cookie: renter.cookie, body: { ...rental, depositMinor: 1 } })).status, 400)
    const repeated = await createBooking(acceptedRenter.cookie)
    assert.equal(repeated, accepted)
    assert.equal((await request("/api/bookings", { cookie: renter.cookie, body: {
      ...rental, startDate: "2035-03-02", endDate: "2035-03-03",
    } })).status, 409)
    await db.update(listings).set({ published: false }).where(eq(listings.id, listingId))
    assert.equal((await request("/api/bookings", { cookie: renter.cookie, body: {
      ...rental, startDate: "2035-03-07", endDate: "2035-03-08",
    } })).status, 404)
    await db.update(listings).set({ published: true }).where(eq(listings.id, listingId))

    stage = "simulated lifecycle, duplicate events, and dispute hold"
    const workflow = (id: string, cookie: string, body: unknown) =>
      request(`/api/bookings/${id}/workflow`, { cookie, body })
    const pickup = { action: "PICKUP_ACK", condition: true, accessories: true, damage: "" }
    const returned = { ...pickup, action: "RETURN_ACK" }
    assert.equal((await workflow(accepted, owner.cookie, pickup)).status, 409)
    await assert.rejects(db.update(bookings).set({ status: "COMPLETED" }).where(eq(bookings.id, accepted)), hasCode("23514"))
    for (const cookie of [owner.cookie, acceptedRenter.cookie]) {
      assert.equal((await workflow(accepted, cookie, { action: "DEPOSIT_ACK" })).status, 200)
      assert.equal((await workflow(accepted, cookie, { action: "DEPOSIT_ACK" })).status, 409)
    }
    assert.equal((await workflow(accepted, owner.cookie, pickup)).status, 409)
    for (const cookie of [owner.cookie, acceptedRenter.cookie]) {
      assert.equal((await request("/api/bookings/verification", { cookie, body: { synthetic: true } })).status, 200)
    }
    for (const [body, finalStatus] of [[pickup, "PICKED_UP"], [returned, "RETURNED"], [{ action: "RELEASE_ACK" }, "COMPLETED"]] as const) {
      assert.equal((await workflow(accepted, owner.cookie, body)).status, 200)
      const secondAck = await workflow(accepted, acceptedRenter.cookie, body)
      assert.equal(secondAck.status, 200)
      assert.equal((await secondAck.json()).status, finalStatus)
    }
    for (const cookie of [owner.cookie, renter.cookie]) assert.equal((await workflow(adjacent, cookie, { action: "DEPOSIT_ACK" })).status, 200)
    assert.equal((await transition(adjacent, renter.cookie, { status: "DISPUTED", reason: "Temporary test deposit issue" })).status, 200)
    for (const cookie of [owner.cookie, renter.cookie]) {
      assert.equal((await workflow(adjacent, cookie, { action: "RELEASE_ACK" })).status, 409)
      assert.equal((await request(`/api/bookings/${adjacent}/resolution`, {
        cookie, body: { status: "CANCELLED", reason: "Temporary unauthorized test decision" },
      })).status, 403)
    }
    stage = "admin authorization, participant statements, and private evidence"
    assert.equal((await request("/api/admin/overview")).status, 401)
    for (const resource of ["overview", "users", "listings", "disputes"]) {
      assert.equal((await request(`/api/admin/${resource}`, { cookie: renter.cookie })).status, 403)
    }
    assert.equal((await request("/api/admin/users", { cookie: renter.cookie, body: { id: renter.id, action: "restore", reason: "Synthetic escalation attempt" } })).status, 403)
    assert.equal((await request("/admin", { cookie: renter.cookie })).status, 404)
    const statementPath = `/api/bookings/${adjacent}/statement`
    assert.equal((await request(statementPath, { cookie: outsider.cookie, body: { statement: "Synthetic unrelated statement" } })).status, 404)
    for (const cookie of [owner.cookie, renter.cookie]) {
      assert.equal((await request(statementPath, { cookie, body: { statement: "Synthetic participant account of the dispute" } })).status, 201)
      assert.equal((await request(statementPath, { cookie, body: { statement: "Synthetic repeated statement" } })).status, 409)
    }
    const form = new FormData()
    form.set("purpose", "DISPUTE")
    form.set("photo", new Blob([new Uint8Array(await readFile("public/equipment/drill.webp"))], { type: "image/webp" }), "equipment.webp")
    const evidence = await fetch(`${origin}/api/bookings/${adjacent}/evidence`, {
      method: "POST", headers: { origin, cookie: renter.cookie }, body: form, signal: AbortSignal.timeout(30000),
    })
    assert.equal(evidence.status, 201)
    const photoPath = `/api/bookings/${adjacent}/evidence/${(await evidence.json()).id}`
    assert.equal((await request(photoPath, { cookie: outsider.cookie })).status, 404)

    await db.insert(administrators).values({ userId: outsider.id })
    const overview = await request("/api/admin/overview", { cookie: outsider.cookie })
    assert.equal(overview.status, 200)
    assert.match(overview.headers.get("cache-control") ?? "", /private.*no-store/)
    const verifiedUsers = await request(`/api/admin/users?q=${encodeURIComponent(renter.email)}`, { cookie: outsider.cookie })
    assert.equal(verifiedUsers.status, 200)
    const [record] = (await verifiedUsers.json()).rows
    assert.equal(record.id, renter.id)
    assert.equal(record.admin, false)
    assert(record.demoVerifiedAt || acceptedRenter.id !== renter.id)
    assert(!Object.keys(record).some((key) => /password|token|secret/i.test(key)))
    const caseList = await request("/api/admin/disputes", { cookie: outsider.cookie })
    const openCase = (await caseList.json()).find((item: { bookingId: string }) => item.bookingId === adjacent)
    assert(openCase)
    const casePage = await request(`/admin/disputes/${openCase.id}`, { cookie: outsider.cookie })
    assert.equal(casePage.status, 200)
    const caseHtml = await casePage.text()
    assert(caseHtml.includes("Synthetic participant account of the dispute"))
    assert(caseHtml.includes("Simulated deposit"))
    const adminEvidence = await request(photoPath, { cookie: outsider.cookie })
    assert.equal(adminEvidence.status, 200)
    assert.match(adminEvidence.headers.get("cache-control") ?? "", /private.*no-store/)
    const decision = await request(`/api/bookings/${adjacent}/resolution`, {
      cookie: outsider.cookie, body: { status: "CANCELLED", reason: "Synthetic test resolution before pickup" },
    })
    assert.equal(decision.status, 200)
    assert.equal((await decision.json()).status, "CANCELLED")
    assert.equal((await request(photoPath, { cookie: outsider.cookie })).status, 404)
    assert.equal((await request(photoPath, { cookie: renter.cookie })).status, 200)
    assert.equal((await db.select().from(rentalActions).where(and(
      eq(rentalActions.bookingId, adjacent), eq(rentalActions.kind, "DEPOSIT_RELEASED"),
    ))).length, 1)
    const direct = { listingId, startDate: "2035-03-07", endDate: "2035-03-09" }
    const directQuote = await request("/api/bookings/quote", { cookie: renter.cookie, body: direct })
    assert.equal(directQuote.status, 200)
    assert.equal((await directQuote.json()).fee, 0)
    const directRequest = await request("/api/bookings", { cookie: renter.cookie, body: direct })
    assert.equal(directRequest.status, 201)
    const directId = String((await directRequest.json()).id)
    assert.equal((await transition(directId, owner.cookie, { status: "ACCEPTED" })).status, 200)
    assert.equal((await workflow(directId, renter.cookie, { action: "DEPOSIT_ACK" })).status, 200)
    assert.equal((await db.select().from(depositRecords).where(eq(depositRecords.bookingId, directId))).length, 0)
    assert.equal((await transition(directId, owner.cookie, { status: "CANCELLED" })).status, 409)
    await assert.rejects(db.update(bookings).set({ status: "CANCELLED" }).where(eq(bookings.id, directId)), hasCode("23514"))
    assert.equal((await workflow(directId, owner.cookie, { action: "DEPOSIT_ACK" })).status, 200)
    const [directRecord] = await db.select().from(depositRecords).where(eq(depositRecords.bookingId, directId))
    assert.equal(directRecord.method, "DIRECT_ARRANGEMENT")
    const rejected = await createBooking(renter.cookie, { ...rental, startDate: "2035-03-10", endDate: "2035-03-11" })
    assert.equal((await transition(rejected, renter.cookie, { status: "REJECTED" })).status, 403)
    assert.equal((await transition(rejected, owner.cookie, { status: "REJECTED" })).status, 200)
    const cancelled = await createBooking(renter.cookie, { ...rental, startDate: "2035-03-11", endDate: "2035-03-12" })
    assert.equal((await transition(cancelled, renter.cookie, { status: "CANCELLED" })).status, 200)
    stage = "listing and account moderation, restoration, and audit records"
    const administrate = (resource: string, id: string, action: string, reason: string) =>
      request(`/api/admin/${resource}`, { cookie: outsider.cookie, body: { id, action, reason } })
    const flag = await request(`/api/listings/${listingId}/report`, {
      cookie: renter.cookie, body: { reason: "Synthetic test report for moderation" },
    })
    assert.equal(flag.status, 201)
    const [report] = await db.select().from(listingReports).where(eq(listingReports.listingId, listingId))
    assert.equal((await administrate("reports", report.id, "review", "Synthetic report reviewed")).status, 200)
    const freeDates = { listingId, startDate: "2035-03-14", endDate: "2035-03-15" }
    assert.equal((await administrate("listings", listingId, "restrict", "Synthetic listing restriction")).status, 200)
    assert.equal((await request("/api/bookings/quote", { cookie: renter.cookie, body: freeDates })).status, 404)
    assert.equal((await request(`/api/owner/listing/${listingId}/state`, { cookie: owner.cookie, body: { state: "PUBLISHED" } })).status, 409)
    assert.equal((await request(`/api/bookings/${directId}`, { cookie: renter.cookie })).status, 200)
    assert.equal((await administrate("listings", listingId, "restore", "Synthetic listing restored")).status, 200)
    assert.equal((await request("/api/bookings/quote", { cookie: renter.cookie, body: freeDates })).status, 200)
    assert.equal((await administrate("users", outsider.id, "restrict", "Synthetic administrator restriction attempt")).status, 403)
    assert.equal((await administrate("users", renter.id, "restrict", "Synthetic account restriction")).status, 200)
    assert.equal((await request("/api/bookings", { cookie: renter.cookie, body: freeDates })).status, 403)
    assert.equal((await request("/api/listings", { cookie: renter.cookie, body: { intent: "draft", data: { title: "Restricted draft" } } })).status, 403)
    assert.equal((await request(`/api/bookings/${directId}`, { cookie: renter.cookie })).status, 200)
    assert.equal((await administrate("users", renter.id, "restore", "Synthetic account restored")).status, 200)
    assert.equal((await request("/api/bookings/quote", { cookie: renter.cookie, body: freeDates })).status, 200)
    const decisions = await db.select().from(auditLogs).where(eq(auditLogs.actorId, outsider.id))
    assert(decisions.some((entry) => entry.reason === "Synthetic listing restriction" && entry.entityId === listingId))
    assert(decisions.some((entry) => entry.reason === "Synthetic account restriction" && entry.subjectUserId === renter.id))
    assert(decisions.some((entry) => entry.reason === "Synthetic test resolution before pickup" && entry.entityId === openCase.id))
    console.log("Administrator-only access, private evidence and statements, reasoned moderation, account restrictions, and restoration verified.")
    console.log("Concurrent overlap, self-booking, unpublished inventory, tampered price, duplicate requests and events, simulated lifecycle, direct acknowledgements, rejection, cancellation, and authorized dispute resolution verified.")
  } catch (error) {
    const statuses = error instanceof assert.AssertionError &&
      typeof error.actual === "number" && typeof error.expected === "number"
      ? ` (received ${error.actual}, expected ${error.expected})` : ""
    console.error(`Rental verification failed during ${stage}${statuses}.`)
    process.exitCode = 1
  } finally {
    try {
      await db.transaction(async (tx) => {
        await tx.delete(bookings).where(inArray(bookings.listingId, fixtureIds))
        await tx.delete(listings).where(and(inArray(listings.id, fixtureIds), eq(listings.title, "Temporary test asset")))
        const fixtureEmails = ["renter", "owner", "outsider"].map(emailFor)
        const fixtureUsers = await tx.select({ id: user.id }).from(user).where(inArray(user.email, fixtureEmails))
        if (fixtureUsers.length) await tx.delete(auditLogs).where(inArray(auditLogs.actorId, fixtureUsers.map(({ id }) => id)))
        await tx.delete(user).where(inArray(user.email, fixtureEmails))
        assert.equal((await tx.select({ id: listings.id }).from(listings).where(inArray(listings.id, fixtureIds))).length, 0)
        assert.equal((await tx.select({ id: user.id }).from(user).where(inArray(user.email, fixtureEmails))).length, 0)
      })
      console.log("Temporary identities and booking fixtures removed.")
    } catch {
      console.error("Temporary fixture cleanup failed.")
      process.exitCode = 1
    } finally {
      await pool.end()
    }
  }
}

main().catch(() => {
  console.error("Development verification could not start.")
  process.exitCode = 1
})

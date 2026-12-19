import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"
import { and, eq, inArray, sql } from "drizzle-orm"
import {
  administrators, bookings, categories, listings, neighborhoods, profiles, session, user,
} from "../lib/db/schema"
import snapshot from "../drizzle/meta/0003_snapshot.json"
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
        WHERE tgrelid IN ('public.auth_user'::regclass, 'public.bookings'::regclass)
          AND tgenabled IN ('O', 'A')
      UNION ALL SELECT 'extension', extname FROM pg_extension
      UNION ALL SELECT 'enum', typname FROM pg_type
        WHERE typnamespace = 'public'::regnamespace AND typtype = 'e'
    `)
    const actual = new Set(inventory.rows.map(({ kind, name }) => `${kind}:${name}`))
    const expected = [
      "constraint:bookings_no_overlap", "constraint:listing_business_matches_owner",
      "trigger:auth_user_create_profile", "trigger:bookings_guard", "trigger:bookings_owner_availability", "extension:btree_gist",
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
      const response = await request("/api/bookings", { body: dates, cookie })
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

    stage = "booking lifecycle"
    for (const body of [
      { status: "DEPOSIT_RECORDED", method: "SIMULATED" },
      { status: "PICKED_UP" },
      { status: "RETURNED" },
    ]) assert.equal((await transition(accepted, owner.cookie, body)).status, 200)
    assert.equal((await transition(accepted, acceptedRenter.cookie, { status: "COMPLETED" })).status, 200)
    console.log("Concurrent overlap, adjacent dates, immutable snapshots and full booking lifecycle verified.")
  } catch (error) {
    const statuses = error instanceof assert.AssertionError &&
      typeof error.actual === "number" && typeof error.expected === "number"
      ? ` (received ${error.actual}, expected ${error.expected})` : ""
    console.error(`Phase 2 verification failed during ${stage}${statuses}.`)
    process.exitCode = 1
  } finally {
    try {
      await db.transaction(async (tx) => {
        await tx.delete(bookings).where(inArray(bookings.listingId, fixtureIds))
        await tx.delete(listings).where(and(inArray(listings.id, fixtureIds), eq(listings.title, "Temporary test asset")))
        const fixtureEmails = ["renter", "owner", "outsider"].map(emailFor)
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

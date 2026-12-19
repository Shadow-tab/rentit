import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"
import { and, eq, inArray, like, sql } from "drizzle-orm"
import {
  administrators, bookings, categories, listings, neighborhoods, profiles, user,
} from "../lib/db/schema"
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
  const disabledListingId = randomUUID()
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
    const email = `${prefix}-${label}@example.invalid`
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
    const migrationResult = await db.execute(sql`
      SELECT
        (SELECT count(*)::int FROM drizzle.__drizzle_migrations) AS applied,
        (SELECT contype FROM pg_constraint WHERE conrelid = 'public.bookings'::regclass AND conname = 'bookings_no_overlap') AS exclusion,
        (SELECT count(*)::int FROM public.categories WHERE slug IN ('cars', 'motorcycles') AND NOT booking_enabled) AS disabled
    `)
    assert(Number(migrationResult.rows[0].applied) >= 2)
    assert.equal(migrationResult.rows[0].exclusion, "x")
    assert.equal(migrationResult.rows[0].disabled, 2)
    console.log("Migration ledger, exclusion constraint, and disabled vehicle categories verified.")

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
    const [disabledCategory] = await db.select().from(categories).where(eq(categories.slug, "motorcycles"))
    const [location] = await db.select().from(neighborhoods).where(eq(neighborhoods.slug, "f-7"))
    const fixture = {
      ownerId: owner.id, neighborhoodId: location.id, title: "Temporary test asset",
      description: "Synthetic fixture", dailyRateMinor: 10000, depositMinor: 5000, published: true,
    }
    await db.insert(listings).values([
      { ...fixture, id: listingId, categoryId: standardCategory.id },
      { ...fixture, id: disabledListingId, categoryId: disabledCategory.id },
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
    assert.equal((await request("/api/bookings", {
      body: { ...rental, listingId: disabledListingId }, cookie: renter.cookie,
    })).status, 404)
    await assert.rejects(db.insert(bookings).values({
      ...validBooking, listingId: disabledListingId,
    }), hasCode("23514"))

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
        const fixtureIds = [listingId, disabledListingId]
        await tx.delete(bookings).where(inArray(bookings.listingId, fixtureIds))
        await tx.delete(listings).where(and(inArray(listings.id, fixtureIds), eq(listings.title, "Temporary test asset")))
        await tx.delete(user).where(like(user.email, `${prefix}-%@example.invalid`))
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

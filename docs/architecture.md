# Rent!t Phase 2 architecture

Rent!t uses Next.js App Router and Neon PostgreSQL through Drizzle. Auth handlers live under `/api/auth`. Better Auth stores credentials and sessions in PostgreSQL, hashes passwords with its supported defaults, and checks the configured origin for CSRF. Sessions expire after seven days with a one-day update interval. Cookies are HttpOnly and SameSite=Lax, with Secure enabled on HTTPS. Loopback HTTP supports local development. Set an HTTPS origin for production. Email verification has no configured delivery provider. [Better Auth Next.js integration](https://better-auth.com/docs/integrations/next)

Rate limits use shared PostgreSQL storage. Without trusted client IP forwarding, Better Auth applies a shared bucket per path. In production, configure `AUTH_CLIENT_IP_HEADER` only behind an ingress that strips or overwrites that header and prevents clients from reaching the app directly. The email endpoints allow eight sign-in or five registration attempts per minute per bucket. [Better Auth options](https://better-auth.com/docs/reference/options)

## Access and data

Server code validates the session on account and booking requests. Standard users can list and rent. Profiles default to individual ownership, and a business is owned by a standard user. Database administrators provision app administrators through the `administrators` membership table. No web entry point grants this membership. Customer identity comes from the session, and private booking reads and transitions query by booking ID and participant ID together. Public listing projections include city and neighborhood and exclude identity, session, and booking data.

Use separate migration and runtime credentials when provisioning production. The runtime role needs access to application tables, including session, credential, and rate-limit writes. It should receive SELECT only on administrator membership and no schema DDL rights. The profile trigger inserts a profile as part of user creation, so grant profile INSERT to the runtime role. Run schema changes once from a restricted operator session. The existing development endpoint uses its configured role.

## Rentals

Each listing is one bookable asset or bundle. Store dates as calendar dates and use `[start, end)` intervals so a return and a new rental can share a date. REQUESTED bookings can coexist. ACCEPTED, DEPOSIT_RECORDED, PICKED_UP, RETURNED, and DISPUTED bookings block the same listing for overlapping dates. PostgreSQL enforces this under concurrent writes using an exclusion constraint and `btree_gist`. Completed, cancelled and rejected bookings release the reservation. A trigger freezes the dates, parties, listing, and PKR minor-unit price and deposit snapshots. [PostgreSQL range constraints](https://www.postgresql.org/docs/current/rangetypes.html#RANGETYPES-CONSTRAINT)

Owners accept or reject requests, record a simulated or direct-arrangement deposit, and record pickup and return. Renters can cancel pending requests and confirm completion after return. Either participant can cancel before pickup or open a dispute after a deposit record and before completion. Administrator resolution records an audit event. Booking transitions serialize per booking and commit their evidence and status events together. Deposit records describe arrangements only. The application has no payment or escrow flow.

Booking endpoints support POST requests at `/api/bookings`, GET and PATCH at `/api/bookings/{id}`, and POST resolution at `/api/bookings/{id}/resolution`. Mutations enforce the configured origin. The development seed includes the default catalog, Islamabad and Rawalpindi neighborhoods, and synthetic sample listings with no login account or rental history. See the [marketplace guide](marketplace.md) for presentation and booking behavior. Motorcycles and cars are seeded as coming soon and disabled for booking.

## Migrations and verification

Review both generated and custom SQL under `drizzle/`. Use `RENTIT_CONFIRM_DEV_DB=yes npm run db:migrate` only after confirming the existing configured Neon development database. Use `npm run db:check` to check the migration history. Apply migrations in sequence and keep any local environment file ignored and restricted to the owner.

With the development server running at the localhost `BETTER_AUTH_URL`, use `RENTIT_CONFIRM_DEV_DB=yes npm run db:verify`. The check creates unique synthetic identities and bookings, exercises the real HTTP handlers and SQL constraints, and removes those fixtures when it finishes. Run it against a quiet development server so the shared registration rate limit has capacity.

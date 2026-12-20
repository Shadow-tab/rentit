# Rent!t administration

Approved administrators use `/admin` for the marketplace totals, user search, synthetic verification records, listings, reports, disputes and the moderation audit. Membership comes from the server-controlled `administrators` table. A trusted operator can provision an existing account using its internal user ID and restricted database access. The web application has no administrator enrollment or role-management operation. After privately confirming the intended account, a trusted operator can run a parameterized `INSERT INTO administrators (user_id) VALUES ($1) ON CONFLICT DO NOTHING` using that account’s internal ID.

Account restrictions stop new booking requests, acceptances, listing changes, business changes, listing photo changes and new favorites. A restricted account can sign in, review its history and finish existing rentals or disputes. Its active inventory is hidden during the restriction. Listing moderation hides the individual item while preserving its publication state and booking history. Restoring either restriction does not reopen archived inventory or make an unpublished listing public. Reporting a listing and reviewing a report are separate operations.

Dispute cases retain both participants’ statements, the booking timeline, handover acknowledgements, deposit ledger and the administrative decision reason. Evidence is available to participants and to administrators reviewing an open case. Disputed bookings continue to block the reserved dates. The resolution controls retain Phase 5’s transition restrictions. Platform-managed events use the simulated ledger. Identity verification remains synthetic, and the app does not collect identification documents or connect to NADRA.

## Access-control review

- Administrative pages and JSON reads validate membership on the server. Administrative mutations verify the request origin and administrator membership independently of page navigation. Mutations recheck membership within their transactions. Administrator accounts require operator management.
- User search selects an explicit set of account fields. It excludes password hashes, session tokens, secrets, and identity documents. Status changes and dispute decisions store a reason and audit reference.
- Participant booking mutations and statements query the booking by both participant and booking ID. Private photo downloads verify access and use private, non-cacheable responses. Booking and inventory upload paths validate decoded file format and size and re-encode images.
- The existing booking overlap constraint, immutable price snapshots, role checks, and restricted listing trigger remain in force. The database checks account and listing restrictions when a request is created or accepted.
- Deployments must keep the existing database and optional Blob credentials server-only and set the production HTTPS Better Auth URL. Give the application role read access to administrator membership and keep membership writes and schema changes in restricted operator roles. This phase does not create a production deployment.

Run the usual typecheck, lint and production build. Apply the reviewed migration to the approved development database and use `RENTIT_CONFIRM_DEV_DB=yes npm run db:verify` against the local build. The verifier uses synthetic participants and provisions temporary administrator membership only for the duration of the test.

The default response policy blocks framing, plug-ins, foreign form targets and
referrer disclosure. API responses default to private, non-cacheable handling.
Vercel production requires an HTTPS Better Auth origin. Auth rate limiting uses
Vercel ingress’s overwritten client-IP header. Other environments share
a fallback bucket. Better Auth encrypts newly stored OAuth access and refresh
tokens. Rent!t uses the browser authorization-code flow and discards unused
provider ID tokens on account writes. Existing provider records have not been
rewritten. Review and revoke legacy provider tokens before moving any existing
OAuth records into production. See [the release runbook](deployment.md).

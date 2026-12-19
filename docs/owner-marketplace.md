# Owner marketplace

Signed-in users can open the owner dashboard from their account, create business profiles and storefronts, and rent equipment through the same account. The dashboard reads inventory and rental activity for the current owner. Recorded rental earnings use completed booking price snapshots and exclude deposits. They represent recorded rental value.

The listing wizard saves incomplete drafts separately from public inventory. Publishing moves the draft into the marketplace. Owners can edit and preview listings, pause and republish them, or archive them while retaining rental history. Public pages show city and neighborhood, the public owner display name or storefront, and the pickup or delivery preference. Handover and refundable deposits are arranged directly.

Owners can block date ranges with an exclusive end date. The booking and owner write paths synchronize on the listing record. Existing accepted and active rentals cannot be overridden, and the booking trigger rejects requests and acceptances covering blocked dates. The original PostgreSQL booking exclusion constraint and immutable price snapshots still apply.

## Product photos

The local demonstration photo selector uses the existing equipment assets. When `BLOB_READ_WRITE_TOKEN` is configured for an existing public Vercel Blob store, authorized owners can attach product photos from listing management. The server accepts still JPEG, PNG and WebP files up to 4 MB, validates decoded dimensions, and emits metadata-free WebP with server-generated names. The uploader is for public listing photography. Keep identities, documents and private evidence out of this workflow. Removing a photo detaches it from the listing; storage retention and cleanup of detached Blob objects are operational tasks. [Vercel Blob SDK](https://vercel.com/docs/vercel-blob/using-blob-sdk)

The local environment has no Blob token, so real remote uploads require configuration and live verification. The demonstration selector and image removal use the development database.

## Database and verification

Apply the reviewed owner-marketplace migration to the approved development database with `RENTIT_CONFIRM_DEV_DB=yes npm run db:migrate`. The Phase 2 verification command checks the latest schema, booking constraints, account isolation, concurrent reservations, and disabled vehicle categories. Owner browser verification uses two synthetic accounts and covers listing publication, ownership, location and price validation, business storefronts, availability, pause and archive.

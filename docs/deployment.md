# Rent!t release on Vercel

Run the following as an authorized release operator. Use a separate clean Neon production database named `rentit_release` in the approved Rent!t project. Provision it empty, without cloning or restoring development data. Use a separate isolated database for preview and smoke tests.

## Initialize the database

Use the migration owner's **direct TLS** Neon endpoint. Obtain the two connection strings separately from the secret manager. The owner credential must stay outside Vercel. The application rejects Vercel production database URLs that do not specify the release database, runtime login and TLS. Disable shell tracing before handling secrets.

```bash
npm ci
npm run db:check
set +x
read -rs -p 'Direct release migration URL: ' RENTIT_RELEASE_DATABASE_URL
printf '\n'
export RENTIT_RELEASE_DATABASE_URL
RENTIT_CONFIRM_EMPTY_RELEASE_DB=yes node --import tsx scripts/bootstrap-release.ts
unset RENTIT_RELEASE_DATABASE_URL
```

Stop if bootstrap fails. It refuses a populated or previously initialized database. It installs the reviewed migrations and seeds only categories, cities and neighborhoods. The development seed also creates a synthetic user and listings and is unsuitable for this database.

In a trusted psql session as the same migration owner connected to `rentit_release`, create a fresh SQL login and set its password interactively. A SQL-created Neon role avoids the privileged membership assigned to console-created roles. Use a secure libpq service and credential store for the example connection.

```bash
psql 'service=rentit-release-owner' -X -v ON_ERROR_STOP=1
```

```sql
CREATE ROLE rentit_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
\password rentit_runtime
\i scripts/release-grants.sql
\quit
```

The grant script checks launch data is empty, keeps schema changes and administrator membership writes with the owner, and limits runtime writes to required tables and columns. PostgreSQL row locks require UPDATE privilege on at least one column. On administrator membership and locked catalog tables, runtime can update only the timestamp column. Provision any launch administrator after the clean-data check through the documented operator workflow. Apply later reviewed migrations and grant changes as the owner through the migration workflow, never at application startup.

## Configure and release

Set `RENTIT_VERCEL_PROJECT` and `RENTIT_VERCEL_SCOPE` to the approved Vercel project and team slugs. Deploy from a clean export of the reviewed revision so local files and credentials stay out of the upload. The environment commands prompt for values. For existing keys, use `vercel env update` with the same environment and visibility.

```bash
release_dir=$(mktemp -d)
git archive HEAD | tar -x -C "$release_dir"
cd "$release_dir"
vercel link --project "$RENTIT_VERCEL_PROJECT" --scope "$RENTIT_VERCEL_SCOPE"
vercel env add DATABASE_URL production --sensitive
vercel env add BETTER_AUTH_SECRET production --sensitive
vercel env add BETTER_AUTH_URL production
# If Google OAuth is enabled
vercel env add GOOGLE_CLIENT_ID production
vercel env add GOOGLE_CLIENT_SECRET production --sensitive
# If public listing photo uploads are enabled
vercel env add BLOB_READ_WRITE_TOKEN production --sensitive
# Configure separate Preview values and the fixed Preview hostname first.
vercel deploy
# Once the preview and release gates below pass
vercel deploy --prod
```

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | TLS Neon URL for `rentit_runtime` on `rentit_release`. Use a pooled endpoint for the application. |
| `BETTER_AUTH_SECRET` | Fresh stable production secret of at least 32 characters. Keep it in the secret manager across releases. |
| `BETTER_AUTH_URL` | Exact canonical production HTTPS origin, with no path. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional pair for a production Google Web application. Register exactly `<BETTER_AUTH_URL>/api/auth/callback/google` in Google Cloud. |
| `BLOB_READ_WRITE_TOKEN` | Optional server-only credential scoped to the production **public** listing-photo store. Private rental evidence stays in PostgreSQL. |
| `RENTIT_SIMULATED_FEE_BPS` | Optional simulated fee in basis points. Default 250. |

Keep Vercel system environment variables enabled so the app can detect `VERCEL=1`. Use standard direct Vercel ingress. Vercel overwrites `X-Forwarded-For` under that setup. Rent!t accepts a single IPv4 or IPv6 address from that header, discards ambiguous values and overwrites any caller-supplied internal auth IP header. Custom trusted proxies are outside this configuration.

## Release gates

- On an isolated Vercel preview using a fixed HTTPS hostname and its own credentials and database, verify ingress overwrites forwarded IP values and that changing client-supplied forwarding headers cannot change the auth rate-limit bucket. Check HTTPS redirection, HSTS and Secure, HttpOnly, SameSite=Lax session cookies. Never log the cookie value.
- Check the browser console and `securitypolicyviolation` events for the report-only script CSP while navigating the home page, marketplace and authentication routes, switching themes, and using OAuth. Keep the script policy report-only until the preview shows no unexpected violations. The existing baseline policy remains enforced. Inspect reports in the browser. The same-origin reporting route discards payloads and does not log or forward them.
- If Google is enabled, test the full callback and cancellation against the isolated preview identity and its exact registered callback. Then confirm the production registration in Google Cloud.
- If Blob is enabled, use a separate preview store to check authorized upload and public listing image retrieval. Check that anonymous uploads are denied and private booking evidence remains participant-scoped. Confirm the production credential points only to the intended store.
- Before exposing the production domain, verify Vercel has only the runtime database credential, the intended HTTPS origin, and production-only integration values.

[Vercel request headers](https://vercel.com/docs/headers/request-headers) ·
[Vercel environment variables](https://vercel.com/docs/environment-variables) ·
[Vercel CLI deployment](https://vercel.com/docs/projects/deploy-from-cli) ·
[Google OAuth for web applications](https://developers.google.com/identity/protocols/oauth2/web-server) ·
[Vercel Blob SDK](https://vercel.com/docs/vercel-blob/using-blob-sdk) ·
[Neon PostgreSQL roles](https://neon.com/docs/manage/roles)

# Rent!t

Pakistan-first rental marketplace for everyday equipment and businesses.

## Development

Install dependencies and create a local environment file if one does not already exist.

```bash
npm ci
(umask 077; test -e .env.local || cp .env.example .env.local)
chmod 600 .env.local
```

Set `DATABASE_URL` to the existing Rent!t development Neon connection string.
Use `http://localhost:3000` for `BETTER_AUTH_URL`. Generate the auth secret
directly into the ignored file.

```bash
node --input-type=module -e 'import { randomBytes } from "node:crypto"; import { appendFileSync, readFileSync } from "node:fs"; import { parse } from "dotenv"; const path = ".env.local"; if (!parse(readFileSync(path)).BETTER_AUTH_SECRET) appendFileSync(path, "\nBETTER_AUTH_SECRET=" + randomBytes(32).toString("hex") + "\n")'
```

Review the migrations and use the following commands only for the confirmed Rent!t development target.

```bash
npm run db:check
RENTIT_CONFIRM_DEV_DB=yes npm run db:migrate
RENTIT_CONFIRM_DEV_DB=yes npm run db:seed
npm run dev
```

Visit `/register` or `/sign-in`. The signed-in account page is at `/account`.
Read the [architecture guide](docs/architecture.md) for booking rules, operational permissions, and integration verification.

Run the production build and quality checks:

```bash
npm run build
npm run lint
npm run typecheck
```

## UI foundation

The project uses Next.js App Router, TypeScript, Tailwind CSS v4, and shadcn/ui
with Radix primitives. Add shadcn components with:

```bash
npx shadcn@latest add button
```

The `@react-bits` registry is configured in `components.json`; its components can
be added the same way:

```bash
npx shadcn@latest add @react-bits/Aurora-TS-TW
```

Components are added locally and can be imported from `@/components/ui`, for
example:

```tsx
import { Button } from "@/components/ui/button"
```

## Marketplace

Visit `/explore` to search equipment, `/list` to publish a listing, and
`/bookings` to manage rental requests. The development seed includes clearly
labeled demonstration items across nine equipment categories. Read the
[marketplace guide](docs/marketplace.md) for the migration, design assets, and
verification commands.

## Owner marketplace

Open `/owner` from your account to manage equipment, drafts, business storefronts,
availability, and rental requests. See the [owner marketplace guide](docs/owner-marketplace.md)
for migration, photo storage and verification details.

## Rental checkout

Rent!t supports server-priced requests, demo deposit commitments, and independent
pickup and return checklists. See the [digital rental workflow](docs/rental-workflow.md)
for the deposit modes, private photos, administrator decisions, and verification.

## Administration

Approved administrators can open `/admin` from their account.
See the [administration guide](docs/administration.md) for moderation behavior,
private case records, provisioning and verification.

## Vercel release

Use the Next.js preset and Node.js 24.x. Set server-only `DATABASE_URL`,
`BETTER_AUTH_SECRET`, and `BETTER_AUTH_URL` (the exact deployment HTTPS origin).
Google sign-in also needs `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`; register
`<BETTER_AUTH_URL>/api/auth/callback/google` for each enabled origin. Real
listing uploads require an optional `BLOB_READ_WRITE_TOKEN`. See `.env.example`
for the other optional settings.

Apply the reviewed migrations to the intended database before routing traffic.
Keep the development seed and verification commands on the development database.
Provision administrator membership privately using the [administration guide](docs/administration.md).

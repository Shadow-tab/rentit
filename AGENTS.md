<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Rent!t database and authentication

- Use the existing development Neon database and version-controlled Drizzle migrations.
- Review generated and custom SQL before running migrations. Keep the booking exclusion constraint and snapshot trigger covered by the integration check.
- Keep Better Auth and database access server-only. Authenticate and authorize independently at every private data entry point.
- Keep all credentials in ignored environment files. Never include user or account data in diagnostic output.
- Run development database commands only against the approved development database. See [the architecture guide](docs/architecture.md).

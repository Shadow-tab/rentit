import { Pool } from "@neondatabase/serverless"
import { drizzle } from "drizzle-orm/neon-serverless"
import { migrate } from "drizzle-orm/neon-serverless/migrator"
import { seedCatalog } from "./catalog"

async function main() {
  const connection = process.env.RENTIT_RELEASE_DATABASE_URL
  if (!connection || process.env.RENTIT_CONFIRM_EMPTY_RELEASE_DB !== "yes") {
    throw new Error("An explicitly approved empty release database is required.")
  }
  const url = new URL(connection)
  if (!["postgres:", "postgresql:"].includes(url.protocol) ||
      !url.hostname.endsWith(".neon.tech") || url.hostname.includes("-pooler.") ||
      !["require", "verify-full"].includes(url.searchParams.get("sslmode") ?? "") ||
      decodeURIComponent(url.pathname) !== "/rentit_release") {
    throw new Error("Use a direct TLS Neon connection to the separately provisioned rentit_release database.")
  }
  const pool = new Pool({ connectionString: connection, connectionTimeoutMillis: 10000 })
  try {
    const { rows: [target] } = await pool.query(`
      SELECT current_database() = 'rentit_release'
        AND NOT EXISTS (SELECT FROM pg_namespace WHERE nspname = 'drizzle')
        AND NOT EXISTS (SELECT FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                       WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm', 'f')) AS ready
    `)
    if (!target.ready) throw new Error("The release database must be empty.")
    const db = drizzle(pool)
    await migrate(db, { migrationsFolder: "./drizzle" })
    await db.transaction(seedCatalog)
    console.log("Release schema and reference catalog initialized.")
  } finally {
    await pool.end()
  }
}

main().catch(() => {
  console.error("Release bootstrap stopped. Check the empty-target guard, TLS, owner permissions, and migration state.")
  process.exitCode = 1
})

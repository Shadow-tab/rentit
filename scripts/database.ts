import { config } from "dotenv"
import { Pool } from "@neondatabase/serverless"
import { drizzle } from "drizzle-orm/neon-serverless"
import { getDatabaseUrl } from "../lib/db/env"

export function openDevelopmentDatabase() {
  const { parsed } = config({ path: ".env.local", quiet: true })
  if (process.env.RENTIT_CONFIRM_DEV_DB !== "yes" || process.env.NODE_ENV === "production") {
    throw new Error("This command requires a confirmed development database.")
  }
  const connectionString = getDatabaseUrl()
  if (connectionString !== parsed?.DATABASE_URL || !new URL(connectionString).hostname.endsWith(".neon.tech")) {
    throw new Error("Use the existing Neon database configured in .env.local.")
  }
  const pool = new Pool({ connectionString, connectionTimeoutMillis: 10000 })
  return { pool, db: drizzle(pool) }
}

import "server-only"

import { Pool } from "@neondatabase/serverless"
import { drizzle } from "drizzle-orm/neon-serverless"
import { getDatabaseUrl } from "./env"

const globalForDatabase = globalThis as typeof globalThis & {
  neonPool?: Pool
}

export const pool =
  globalForDatabase.neonPool ?? new Pool({ connectionString: getDatabaseUrl() })

if (process.env.NODE_ENV !== "production") {
  globalForDatabase.neonPool = pool
}

export const db = drizzle(pool)

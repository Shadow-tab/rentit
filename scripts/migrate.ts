import { migrate } from "drizzle-orm/neon-serverless/migrator"
import { openDevelopmentDatabase } from "./database"

async function main() {
  const { db, pool } = openDevelopmentDatabase()
  try {
    await migrate(db, { migrationsFolder: "./drizzle" })
    console.log("Drizzle migrations applied.")
  } finally {
    await pool.end()
  }
}

main().catch(() => {
  console.error("Migration failed. Check development database connectivity, permissions, and schema state.")
  process.exitCode = 1
})

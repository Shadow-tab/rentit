import { config as loadDotenv } from "dotenv"
import { defineConfig } from "drizzle-kit"
import { fileURLToPath } from "node:url"
import { getDatabaseUrl } from "./lib/db/env"

loadDotenv({
  path: fileURLToPath(new URL(".env.local", import.meta.url)),
  quiet: true,
})

export default defineConfig({
  dialect: "postgresql",
  schema: "./lib/db/schema/index.ts",
  dbCredentials: {
    url: getDatabaseUrl(),
  },
  out: "./drizzle",
})

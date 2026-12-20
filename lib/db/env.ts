export function getDatabaseUrl() {
  const databaseUrl = process.env.DATABASE_URL

  if (!databaseUrl) {
    throw new Error("DATABASE_URL must be set in .env.local or the environment.")
  }

  let parsedUrl: URL
  try {
    parsedUrl = new URL(databaseUrl)
  } catch {
    throw new Error("DATABASE_URL must be a valid PostgreSQL connection URL.")
  }

  if (
    !["postgres:", "postgresql:"].includes(parsedUrl.protocol) ||
    !parsedUrl.hostname
  ) {
    throw new Error("DATABASE_URL must be a valid PostgreSQL connection URL.")
  }

  if (process.env.VERCEL_ENV === "production" && (
    parsedUrl.username !== "rentit_runtime" ||
    parsedUrl.pathname !== "/rentit_release" ||
    !parsedUrl.hostname.endsWith(".neon.tech") ||
    !["require", "verify-full"].includes(parsedUrl.searchParams.get("sslmode") ?? "")
  )) {
    throw new Error("Vercel production requires a TLS Neon connection as rentit_runtime to rentit_release.")
  }

  return databaseUrl
}

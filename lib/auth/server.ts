import "server-only"

import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { createAuthMiddleware, APIError } from "better-auth/api"
import { z } from "zod"
import { db } from "@/lib/db"
import * as schema from "@/lib/db/schema/auth"
import { authClientIpHeader } from "./client-ip"

const env = z.object({
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
}).parse(process.env)

const url = new URL(env.BETTER_AUTH_URL)
if (process.env.VERCEL_ENV === "production" && url.protocol !== "https:") {
  throw new Error("BETTER_AUTH_URL must use HTTPS in Vercel production.")
}

if (
  url.href !== `${url.origin}/` ||
  (url.protocol !== "https:" &&
    !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)))
) {
  throw new Error("BETTER_AUTH_URL must be an HTTPS origin or a loopback HTTP origin.")
}

const credentials = z.object({
  email: z.email().max(254),
  password: z.string().min(12).max(128),
})
const registration = credentials.extend({ name: z.string().trim().min(1).max(100) })

const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim()
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim()
const google = googleClientId && googleClientSecret
  ? { clientId: googleClientId, clientSecret: googleClientSecret }
  : undefined

export const googleSignInEnabled = Boolean(google)

export const auth = betterAuth({
  appName: "Rent!t",
  baseURL: url.origin,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [url.origin],
  database: drizzleAdapter(db, { provider: "pg", schema, transaction: true }),
  socialProviders: google ? { google } : {},
  account: { encryptOAuthTokens: true },
  databaseHooks: {
    account: {
      create: { before: async (account) => ({ data: { ...account, idToken: null } }) },
      update: { before: async (account) => ({ data: { ...account, idToken: null } }) },
    },
  },
  // Rent!t uses Google to authenticate and link accounts. Provider tokens stay server-side.
  disabledPaths: ["/get-access-token", "/refresh-token", "/account-info"],
  onAPIError: { errorURL: new URL("/sign-in?googleError=1", url).href },
  emailAndPassword: { enabled: true, minPasswordLength: 12, maxPasswordLength: 128 },
  session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
  advanced: {
    useSecureCookies: url.protocol === "https:",
    defaultCookieAttributes: { httpOnly: true, sameSite: "lax" },
    ipAddress: { ipAddressHeaders: [authClientIpHeader] },
  },
  logger: { disabled: true },
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 8 },
      "/sign-up/email": { window: 60, max: 5 },
      "/sign-in/social": { window: 60, max: 15 },
      "/link-social": { window: 60, max: 10 },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if ((ctx.path === "/sign-in/social" || ctx.path === "/link-social") && ctx.body?.idToken) {
        throw new APIError("BAD_REQUEST", { message: "Use the browser Google sign-in flow." })
      }
      const validator = ctx.path === "/sign-up/email" ? registration :
        ctx.path === "/sign-in/email" ? credentials : null
      if (validator && !validator.safeParse(ctx.body).success) {
        throw new APIError("BAD_REQUEST", { message: "Check the email, name and password requirements." })
      }
    }),
  },
})

import "server-only"

import { cache } from "react"
import { eq } from "drizzle-orm"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { db } from "@/lib/db"
import { administrators } from "@/lib/db/schema/people"
import { auth } from "./server"

export class AccessError extends Error {
  constructor(readonly status: 401 | 403, message?: string) {
    super(message ?? (status === 401 ? "Sign in required." : "Access denied."))
  }
}

export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }))

export async function requireUser() {
  const session = await getSession()
  if (!session) throw new AccessError(401)
  return session.user
}

export async function isAdministrator(userId: string) {
  const [membership] = await db.select({ id: administrators.userId })
    .from(administrators).where(eq(administrators.userId, userId)).limit(1)
  return Boolean(membership)
}

export async function requireAdministrator() {
  const user = await requireUser()
  if (!await isAdministrator(user.id)) throw new AccessError(403)
  return user
}

export async function requirePageSession() {
  const session = await getSession()
  if (!session) redirect("/sign-in")
  return session
}

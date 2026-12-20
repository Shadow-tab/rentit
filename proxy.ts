import { randomBytes } from "node:crypto"
import { NextResponse, type NextRequest } from "next/server"

export function proxy(request: NextRequest) {
  const nonce = randomBytes(16).toString("base64")
  const policy = `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'; report-uri /api/csp-report`
  const headers = new Headers(request.headers)
  headers.set("x-nonce", nonce)
  // Next reads this request header to nonce its own scripts during rendering.
  headers.set("Content-Security-Policy", policy)
  const response = NextResponse.next({ request: { headers } })
  response.headers.set("Content-Security-Policy-Report-Only", policy)
  return response
}

export const config = {
  matcher: ["/((?!api/|_next/|equipment/|icon.svg|apple-icon.png).*)"],
}

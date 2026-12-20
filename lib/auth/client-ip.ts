import { isIP } from "node:net"

export const authClientIpHeader = "x-rentit-client-ip"

export function trustedAuthHeaders(headers: Headers, onVercel: boolean) {
  const trusted = new Headers(headers)
  trusted.delete(authClientIpHeader)

  // Vercel overwrites X-Forwarded-For at its ingress. Accept a single address.
  const address = onVercel ? headers.get("x-forwarded-for")?.trim() : undefined
  if (address && isIP(address) && !address.includes("%")) {
    trusted.set(authClientIpHeader, address)
  }

  return trusted
}
